import { Prisma, PaymentMethod } from "../../generated/client";
import { prisma } from "../../utils/prisma";
import { CreateOrderBody } from "common";
import { z } from "zod";
import {
  updateCacheForNewOrder,
  updateCacheForOrderPickup,
  updateCacheForOrderConfirmation,
} from "../fundraiser/fundraiser.services";
import { Decimal } from "decimal.js";
import { addDays, endOfDay, startOfDay } from "date-fns";
import { TZDate } from "@date-fns/tz";
import { isWithinPickupUndoWindow } from "./order.pickup";

// Pickup reminders are scheduled around the fundraiser's local calendar day,
// which is always Eastern time regardless of the server's own timezone.
const FUNDRAISER_TIME_ZONE = "America/New_York";

const getConfirmedCountsByItem = async (
  tx: Prisma.TransactionClient,
  itemIds: string[],
  excludeOrderId?: string
) => {
  if (itemIds.length === 0) {
    return new Map<string, number>();
  }

  const results = await tx.orderItems.groupBy({
    by: ["itemId"],
    where: {
      itemId: { in: itemIds },
      ...(excludeOrderId
        ? {
            orderId: { not: excludeOrderId },
          }
        : {}),
      order: {
        OR: [{ paymentStatus: "CONFIRMED" }, { pickedUp: true }],
      },
    },
    _sum: { quantity: true },
  });

  const counts = new Map<string, number>();
  itemIds.forEach((id) => counts.set(id, 0));
  results.forEach((result) => {
    counts.set(result.itemId, result._sum.quantity ?? 0);
  });

  return counts;
};

const mergeRequestedItemsByItemId = <
  T extends { itemId: string; quantity: number },
>(
  requestedItems: T[]
): T[] => {
  const requestedItemsById = new Map<string, number>();

  requestedItems.forEach((requestedItem) => {
    requestedItemsById.set(
      requestedItem.itemId,
      (requestedItemsById.get(requestedItem.itemId) ?? 0) +
        requestedItem.quantity
    );
  });

  return Array.from(requestedItemsById.entries()).map(([itemId, quantity]) => ({
    itemId,
    quantity,
  })) as T[];
};

const assertInventoryAvailable = async (
  tx: Prisma.TransactionClient,
  requestedItems: { itemId: string; quantity: number }[],
  excludeOrderId?: string
) => {
  const mergedRequestedItems = mergeRequestedItemsByItemId(requestedItems);
  const itemIds = mergedRequestedItems.map((item) => item.itemId);
  const items = await tx.item.findMany({
    where: { id: { in: itemIds } },
    select: { id: true, limit: true, name: true },
  });
  const confirmedCounts = await getConfirmedCountsByItem(
    tx,
    itemIds,
    excludeOrderId
  );

  for (const orderItem of mergedRequestedItems) {
    const item = items.find((i) => i.id === orderItem.itemId);
    if (!item) {
      throw new Error(`Item ${orderItem.itemId} not found`);
    }

    if (item.limit === null) {
      continue;
    }

    const confirmedCount = confirmedCounts.get(orderItem.itemId) ?? 0;
    const newTotal = confirmedCount + orderItem.quantity;
    if (newTotal > item.limit) {
      const available = Math.max(0, item.limit - confirmedCount);
      throw new Error(
        `Insufficient stock for ${item.name}. Available: ${available}, Requested: ${orderItem.quantity}`
      );
    }
  }
};

const assertReferralValidForFundraiser = async (
  tx: Prisma.TransactionClient,
  fundraiserId: string,
  referralId?: string,
) => {
  if (!referralId) {
    return;
  }

  const referral = await tx.referral.findUnique({
    where: { id: referralId },
    select: {
      id: true,
      fundraiserId: true,
    },
  });

  if (!referral) {
    throw new Error("Invalid referral ID");
  }

  if (referral.fundraiserId !== fundraiserId) {
    throw new Error("Referral ID does not belong to this fundraiser");
  }
};

// Full order shape for the order details page (CompleteOrderSchema). Also
// used after editing the referrer so the response matches a fresh GET.
const orderWithReferralInclude = {
  buyer: true,
  fundraiser: {
    select: {
      id: true,
      name: true,
      description: true,
      published: true,
      goalAmount: true,
      imageUrls: true,
      buyingStartsAt: true,
      buyingEndsAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          description: true,
          authorized: true,
          logoUrl: true,
          admins: {
            select: { id: true },
          },
        },
      },
      pickupEvents: {
        orderBy: {
          startsAt: "asc",
        },
      },
    },
  },
  items: {
    select: {
      quantity: true,
      item: {
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          imageUrl: true,
          offsale: true,
          category: true,
        },
      },
    },
  },
  referral: {
    include: {
      referrer: true,
    },
  },
  referralUpdatedBy: true,
} satisfies Prisma.OrderInclude;

export const getOrder = async (orderId: string) => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderWithReferralInclude,
  });

  return order;
};

export const createOrder = async (
  orderBody: z.infer<typeof CreateOrderBody> & {
    buyerId: string;
    markAsPickedUp?: boolean;
    // Seller manual orders may go over an item's cap (extra stock on hand)
    allowOverLimit?: boolean;
  },
) => {
  const mergedOrderItems = mergeRequestedItemsByItemId(orderBody.items);

  const order = await prisma.$transaction(
    async (tx) => {
      if (!orderBody.allowOverLimit) {
        await assertInventoryAvailable(tx, mergedOrderItems);
      }
      await assertReferralValidForFundraiser(
        tx,
        orderBody.fundraiserId,
        orderBody.referralId,
      );

      return tx.order.create({
        data: {
          paymentMethod: orderBody.payment_method,
          paymentStatus:
            orderBody.payment_method === "VENMO" ? "PENDING" : "UNVERIFIABLE",
          pickedUp: orderBody.markAsPickedUp === true,
          pickedUpAt: orderBody.markAsPickedUp === true ? new Date() : null,
          buyerName: orderBody.buyerName,
          buyerNetId: orderBody.buyerNetId,
          buyer: { connect: { id: orderBody.buyerId } },
          fundraiser: { connect: { id: orderBody.fundraiserId } },
          items: {
            create: mergedOrderItems.map((item) => ({
              quantity: item.quantity,
              item: { connect: { id: item.itemId } },
            })),
          },
          ...(orderBody.referralId && {
            referral: { connect: { id: orderBody.referralId } },
          }),
        },
        include: {
          buyer: true,
          fundraiser: {
            select: {
              id: true,
              name: true,
              description: true,
              published: true,
              goalAmount: true,
              imageUrls: true,
              buyingStartsAt: true,
              buyingEndsAt: true,
              organization: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                  authorized: true,
                  logoUrl: true,
                },
              },
              pickupEvents: {
                orderBy: {
                  startsAt: "asc",
                },
              },
            },
          },
          referral: {
            include: {
              referrer: true,
            },
          },
        },
      });
    },
    { isolationLevel: "Serializable" }
  );

  // Update analytics cache outside transaction
  await updateCacheForNewOrder(orderBody.fundraiserId, order.createdAt);

  return order;
};

export const completeOrderPickup = async (orderId: string) => {
  const order = await prisma.$transaction(
    async (tx) => {
      const existingOrder = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          paymentStatus: true,
          pickedUp: true,
          buyerName: true,
          items: {
            select: {
              quantity: true,
              itemId: true,
            },
          },
        },
      });

      if (!existingOrder) {
        throw new Error("Order not found");
      }

      const isAlreadyCountedAgainstCap =
        existingOrder.paymentStatus === "CONFIRMED" || existingOrder.pickedUp;

      // Manual orders were allowed past the cap when created, so re-marking
      // one as picked up (after an undo) must not be blocked by the cap.
      const isManualOrder = existingOrder.buyerName !== null;

      if (!isAlreadyCountedAgainstCap && !isManualOrder) {
        await assertInventoryAvailable(
          tx,
          existingOrder.items.map((item) => ({
            itemId: item.itemId,
            quantity: item.quantity,
          })),
          orderId
        );
      }

      return tx.order.update({
        where: { id: orderId },
        data: {
          pickedUp: true,
          pickedUpAt: new Date(),
        },
        include: {
          buyer: true,
          fundraiser: {
            select: {
              id: true,
              name: true,
              description: true,
              published: true,
              goalAmount: true,
              imageUrls: true,
              buyingStartsAt: true,
              buyingEndsAt: true,
              organization: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                  authorized: true,
                  logoUrl: true,
                },
              },
              pickupEvents: {
                orderBy: {
                  startsAt: "asc",
                },
              },
            },
          },
          items: {
            select: {
              quantity: true,
              item: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                  price: true,
                  imageUrl: true,
                  offsale: true,
                  category: true,
                },
              },
            },
          },
          referral: {
            include: {
              referrer: true,
            },
          },
        },
      });
    },
    { isolationLevel: "Serializable" }
  );

  // Update analytics cache for the fundraiser when an order is picked up, so pending order and picked up order counts are not stale
  await updateCacheForOrderPickup(
    order.fundraiser.id,
    order,
    order.paymentStatus,
  );

  return order;
};

export const undoOrderPickup = async (orderId: string) => {
  const existingOrder = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      pickedUp: true,
      pickedUpAt: true,
      fundraiser: { select: { id: true } },
      paymentStatus: true,
    },
  });

  // If order doesn't exist, or isn't picked up already
  if (!existingOrder || !existingOrder.pickedUp) return null;

  // After 1 minute from being marked picked up, it can no longer be undone
  if (!isWithinPickupUndoWindow(existingOrder.pickedUpAt)) return null;

  const order = await prisma.order.update({
    where: { id: orderId },
    data: {
      pickedUp: false,
      pickedUpAt: null,
    },
    include: {
      buyer: true,
      fundraiser: {
        select: {
          id: true,
          name: true,
          description: true,
          published: true,
          goalAmount: true,
          imageUrls: true,
          buyingStartsAt: true,
          buyingEndsAt: true,
          organization: {
            select: {
              id: true,
              name: true,
              description: true,
              authorized: true,
              logoUrl: true,
            },
          },
          pickupEvents: {
            orderBy: {
              startsAt: "asc",
            },
          },
        },
      },
      items: {
        select: {
          quantity: true,
          item: {
            select: {
              id: true,
              name: true,
              description: true,
              price: true,
              imageUrl: true,
              offsale: true,
              category: true,
            },
          },
        },
      },
      referral: {
        include: {
          referrer: true,
        },
      },
    },
  });

  // Update analytics cache for the fundraiser when an order is picked up, so pending order and picked up order counts are not stale
  await updateCacheForOrderPickup(
    order.fundraiser.id,
    order,
    order.paymentStatus,
  );

  return order;
};

const confirmedOrderInclude = {
  buyer: true,
  items: {
    include: {
      item: {
        select: {
          name: true,
          price: true,
        },
      },
    },
  },
  fundraiser: {
    select: {
      id: true,
      name: true,
      description: true,
      published: true,
      goalAmount: true,
      imageUrls: true,
      buyingStartsAt: true,
      buyingEndsAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          description: true,
          authorized: true,
          logoUrl: true,
        },
      },
      pickupEvents: {
        orderBy: {
          startsAt: "asc",
        },
      },
    },
  },
  referral: {
    include: {
      referrer: true,
    },
  },
} satisfies Prisma.OrderInclude;

export const confirmOrderPayment = async (
  orderId: string,
  paymentMethod?: PaymentMethod,
) => {
  let alreadyConfirmed = false;
  const order = await prisma.$transaction(
    async (tx) => {
      const existingOrder = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: {
            select: {
              quantity: true,
              itemId: true,
            },
          },
        },
      });

      if (!existingOrder) {
        throw new Error("Order not found");
      }

      // Already confirmed: return it unchanged so the analytics cache
      // isn't updated a second time for the same order.
      if (existingOrder.paymentStatus === "CONFIRMED") {
        alreadyConfirmed = true;
        return tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: confirmedOrderInclude,
        });
      }

      await assertInventoryAvailable(
        tx,
        existingOrder.items.map((item) => ({
          itemId: item.itemId,
          quantity: item.quantity,
        })),
        orderId
      );

      return tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: "CONFIRMED",
          ...(paymentMethod && { paymentMethod }),
        },
        include: confirmedOrderInclude,
      });
    },
    { isolationLevel: "Serializable" }
  );

  // Update analytics cache for the fundraiser when payment is confirmed
  if (!alreadyConfirmed) {
    await updateCacheForOrderConfirmation(order.fundraiser.id, order);
  }

  return order;
};

/**
 * Thrown when a requested referrer can't be attached to an order. The handler
 * turns this into a 400; anything else bubbles up as a 500.
 */
export class InvalidOrderReferralError extends Error {}

/**
 * Set, change, or clear (referralId = null) an order's referrer after checkout,
 * recording which admin made the change and when. The new referral must be an
 * approved referral on the order's own fundraiser. Setting the referrer it
 * already has is a no-op, so the audit fields only move on a real change.
 *
 * Referral counts in the seller referrals table are derived from
 * Order.referralId, so they follow automatically.
 */
export const updateOrderReferral = async (
  orderId: string,
  referralId: string | null,
  updatedById: string,
) => {
  return prisma.$transaction(async (tx) => {
    const existingOrder = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, fundraiserId: true, referralId: true },
    });
    if (!existingOrder) {
      throw new InvalidOrderReferralError("Order not found");
    }

    // Nothing to change. Checked before validation so an order that was
    // credited at checkout to a still-pending referrer can be left as is.
    if (existingOrder.referralId === referralId) {
      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: orderWithReferralInclude,
      });
    }

    if (referralId !== null) {
      const referral = await tx.referral.findUnique({
        where: { id: referralId },
        select: { fundraiserId: true, approved: true },
      });
      if (!referral || referral.fundraiserId !== existingOrder.fundraiserId) {
        throw new InvalidOrderReferralError(
          "Referrer is not part of this fundraiser",
        );
      }
      if (!referral.approved) {
        throw new InvalidOrderReferralError("Referrer has not been approved");
      }
    }

    return tx.order.update({
      where: { id: orderId },
      data: {
        referral:
          referralId === null
            ? { disconnect: true }
            : { connect: { id: referralId } },
        referralUpdatedAt: new Date(),
        referralUpdatedBy: { connect: { id: updatedById } },
      },
      include: orderWithReferralInclude,
    });
  });
};

/**
 * Find unpaid orders created at least an hour ago that haven't been sent a payment reminder yet
 */
export const getUnremindedUnpaidOrders = async () => {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  return prisma.order.findMany({
    where: {
      paymentStatus: "PENDING",
      paymentMethod: "VENMO",
      paymentMismatchAt: null,
      createdAt: {
        lte: oneHourAgo,
      },
      paymentRemindedAt: null,
    },
    include: {
      buyer: true,
      fundraiser: {
        select: {
          id: true,
          name: true,
          description: true,
          published: true,
          goalAmount: true,
          imageUrls: true,
          buyingStartsAt: true,
          buyingEndsAt: true,
          organization: {
            select: {
              id: true,
              name: true,
              description: true,
              authorized: true,
              logoUrl: true,
            },
          },
          pickupEvents: {
            orderBy: {
              startsAt: "asc",
            },
          },
        },
      },
    },
  });
};

/**
 * Mark an order as having had its payment reminder sent
 */
export const markOrderPaymentReminded = async (orderId: string) => {
  return prisma.order.update({
    where: { id: orderId },
    data: { paymentRemindedAt: new Date() },
  });
};

/**
 * Find orders, not yet picked up, whose fundraiser has a pickup event tomorrow,
 * that haven't been sent a pickup reminder yet
 */
export const getUnremindedPickupOrders = async () => {
  const tomorrow = addDays(TZDate.tz(FUNDRAISER_TIME_ZONE), 1);
  const tomorrowStart = startOfDay(tomorrow);
  const tomorrowEnd = endOfDay(tomorrow);

  return prisma.order.findMany({
    where: {
      pickedUp: false,
      pickupRemindedAt: null,
      fundraiser: {
        pickupEvents: {
          some: {
            startsAt: {
              gte: tomorrowStart,
              lte: tomorrowEnd,
            },
          },
        },
      },
    },
    include: {
      buyer: true,
      fundraiser: {
        select: {
          id: true,
          name: true,
          description: true,
          published: true,
          goalAmount: true,
          imageUrls: true,
          buyingStartsAt: true,
          buyingEndsAt: true,
          organization: {
            select: {
              id: true,
              name: true,
              description: true,
              authorized: true,
              logoUrl: true,
            },
          },
          pickupEvents: {
            orderBy: {
              startsAt: "asc",
            },
          },
        },
      },
    },
  });
};

/**
 * Mark an order as having had its pickup reminder sent
 */
export const markOrderPickupReminded = async (orderId: string) => {
  return prisma.order.update({
    where: { id: orderId },
    data: { pickupRemindedAt: new Date() },
  });
};

/**
 * Calculate the total amount for an order based on its items and quantities
 */
export const calculateOrderTotal = async (
  orderId: string,
): Promise<Decimal> => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          item: {
            select: {
              price: true,
            },
          },
        },
      },
    },
  });

  if (!order) {
    throw new Error("Order not found");
  }

  const total = order.items.reduce(
    (sum, orderItem) =>
      sum.plus(
        new Decimal(orderItem.item.price.toString()).times(orderItem.quantity),
      ),
    new Decimal(0),
  );

  return total;
};

/**
 * Flag an order as having received a Venmo payment that doesn't match its
 * expected total. Leaves paymentStatus as-is (PENDING) so an admin can
 * resolve it manually via confirmOrderPayment once the discrepancy is sorted out.
 */
export const recordOrderPaymentMismatch = async (
  orderId: string,
  paidAmount: Decimal,
) => {
  return prisma.order.update({
    where: { id: orderId },
    data: {
      paidAmount: paidAmount.toFixed(2),
      paymentMismatchAt: new Date(),
    },
    include: {
      buyer: true,
      fundraiser: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
};
