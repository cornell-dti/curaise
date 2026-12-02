import { prisma } from "../../utils/prisma";
import { Item } from "../../generated/client";
import {
  CreateFundraiserBody,
  UpdateFundraiserBody,
  CreateFundraiserItemBody,
  UpdateFundraiserItemBody,
  CreatePickupEventBody,
  UpdatePickupEventBody,
  CreateAnnouncementBody,
} from "common";
import { z } from "zod";

export const getFundraiser = async (fundraiserId: string) => {
  const fundraiser = await prisma.fundraiser.findUnique({
    where: {
      id: fundraiserId,
    },
    include: {
      organization: {
        include: {
          admins: {
            select: {
              id: true,
            },
          },
        },
      },
      pickupEvents: {
        orderBy: {
          startsAt: "asc",
        },
      },
      announcements: {
        orderBy: {
          createdAt: "desc",
        },
      },
      referrals: {
        include: {
          referrer: true,
        },
      },
    },
  });

  return fundraiser;
};

export const getFundraiserItems = async (fundraiserId: string) => {
  const items = await prisma.item.findMany({
    where: {
      fundraiserId,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  return items;
};

export const getFundraiserOrders = async (fundraiserId: string) => {
  const orders = await prisma.order.findMany({
    where: {
      fundraiserId,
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
        select: { quantity: true, item: true },
      },
      referral: {
        include: {
          referrer: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return orders;
};

export const getAllFundraisers = async () => {
  const fundraisers = await prisma.fundraiser.findMany({
    include: {
      organization: true,
      pickupEvents: {
        orderBy: {
          startsAt: "asc",
        },
      },
      items: {
        select: {
          category: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    where: {
      published: true,
    },
  });

  return fundraisers.map(({ items, ...fundraiser }) => ({
    ...fundraiser,
    itemCategories: [...new Set(items.map((item) => item.category))],
  }));
};

export const createFundraiser = async (
  fundraiserBody: z.infer<typeof CreateFundraiserBody>
) => {
  const fundraiser = await prisma.fundraiser.create({
    data: {
      name: fundraiserBody.name,
      description: fundraiserBody.description,
      venmoUsername: fundraiserBody.venmoUsername,
      venmoEmail: fundraiserBody.venmoEmail,
      goalAmount: fundraiserBody.goalAmount,
      imageUrls: fundraiserBody.imageUrls,
      buyingStartsAt: fundraiserBody.buyingStartsAt,
      buyingEndsAt: fundraiserBody.buyingEndsAt,
      organization: {
        connect: {
          id: fundraiserBody.organizationId,
        },
      },
      pickupEvents: {
        create: fundraiserBody.pickupEvents,
      },
    },
    include: {
      organization: true,
      pickupEvents: true,
    },
  });

  return fundraiser;
};

export const publishFundraiser = async (fundraiserId: string) => {
  const fundraiser = await prisma.fundraiser.update({
    where: {
      id: fundraiserId,
    },
    data: {
      published: true,
    },
    include: {
      organization: true,
      pickupEvents: {
        orderBy: {
          startsAt: "asc",
        },
      },
    },
  });

  return fundraiser;
};

export const updateFundraiser = async (
  fundraiserBody: z.infer<typeof UpdateFundraiserBody> & {
    fundraiserId: string;
  }
) => {
  const fundraiser = await prisma.fundraiser.update({
    where: {
      id: fundraiserBody.fundraiserId,
    },
    data: {
      name: fundraiserBody.name,
      description: fundraiserBody.description,
      venmoUsername: fundraiserBody.venmoUsername ?? null,
      venmoEmail: fundraiserBody.venmoEmail ?? null,
      goalAmount: fundraiserBody.goalAmount ?? null,
      imageUrls: fundraiserBody.imageUrls,
      buyingStartsAt: fundraiserBody.buyingStartsAt,
      buyingEndsAt: fundraiserBody.buyingEndsAt,
    },
    include: {
      organization: true,
      pickupEvents: {
        orderBy: {
          startsAt: "asc",
        },
      },
    },
  });

  return fundraiser;
};

export const createPickupEvent = async (
  pickupEventBody: z.infer<typeof CreatePickupEventBody> & {
    fundraiserId: string;
  }
) => {
  const pickupEvent = await prisma.pickupEvent.create({
    data: {
      location: pickupEventBody.location,
      startsAt: pickupEventBody.startsAt,
      endsAt: pickupEventBody.endsAt,
      fundraiser: {
        connect: {
          id: pickupEventBody.fundraiserId,
        },
      },
    },
  });

  return pickupEvent;
};

export const updatePickupEvent = async (
  pickupEventBody: z.infer<typeof UpdatePickupEventBody> & {
    pickupEventId: string;
  }
) => {
  const pickupEvent = await prisma.pickupEvent.update({
    where: {
      id: pickupEventBody.pickupEventId,
    },
    data: {
      location: pickupEventBody.location,
      startsAt: pickupEventBody.startsAt,
      endsAt: pickupEventBody.endsAt,
    },
  });

  return pickupEvent;
};

export const deletePickupEvent = async (pickupEventId: string) => {
  const pickupEvent = await prisma.pickupEvent.delete({
    where: {
      id: pickupEventId,
    },
  });

  return pickupEvent;
};

export const createFundraiserItem = async (
  itemBody: z.infer<typeof CreateFundraiserItemBody> & { fundraiserId: string }
) => {
  const item = await prisma.item.create({
    data: {
      name: itemBody.name,
      description: itemBody.description,
      price: itemBody.price,
      imageUrl: itemBody.imageUrl,
      limit: itemBody.limit ?? null,
      category: itemBody.category,
      fundraiser: {
        connect: {
          id: itemBody.fundraiserId,
        },
      },
    },
  });

  return item;
};

export const getFundraiserItemForFundraiser = async (
  fundraiserId: string,
  itemId: string
) => {
  const item = await prisma.item.findFirst({
    where: {
      id: itemId,
      fundraiserId,
    },
  });

  return item;
};

export const updateFundraiserItem = async (
  itemBody: z.infer<typeof UpdateFundraiserItemBody> & { itemId: string }
) => {
  if (itemBody.limit !== undefined) {
    const validation = await validateCapUpdate(itemBody.itemId, itemBody.limit ?? null);
    if (!validation.valid) {
      throw new Error(validation.reason);
    }
  }

  const item = await prisma.item.update({
    where: {
      id: itemBody.itemId,
    },
    data: {
      name: itemBody.name,
      description: itemBody.description,
      price: itemBody.price,
      imageUrl: itemBody.imageUrl ?? null,
      offsale: itemBody.offsale,
      limit: itemBody.limit !== undefined ? itemBody.limit : undefined,
      category: itemBody.category,
    },
  });

  return item;
};

export const deleteFundraiserItem = async (itemId: string) => {
  const item = await prisma.item.delete({
    where: {
      id: itemId,
    },
  });

  return item;
};

export const validatePublishedFundraiserItemUpdate = (
  existingItem: Item,
  updates: z.infer<typeof UpdateFundraiserItemBody>
): { valid: boolean; reason?: string } => {
  if (!existingItem.price.equals(updates.price)) {
    return {
      valid: false,
      reason: "Cannot change price of an item in a published fundraiser",
    };
  }

  if (updates.limit === undefined) {
    return { valid: true };
  }

  if (existingItem.limit === null && updates.limit !== null) {
    return {
      valid: false,
      reason: "Cannot add an inventory cap to a published item",
    };
  }

  if (existingItem.limit !== null && updates.limit === null) {
    return {
      valid: false,
      reason: "Cannot remove an inventory cap from a published item",
    };
  }

  if (
    existingItem.limit !== null &&
    updates.limit !== null &&
    updates.limit < existingItem.limit
  ) {
    return {
      valid: false,
      reason: `Cannot decrease inventory cap. Current cap is ${existingItem.limit}`,
    };
  }

  return { valid: true };
};

export const createAnnouncement = async (
  announcementBody: z.infer<typeof CreateAnnouncementBody> & {
    fundraiserId: string;
  }
) => {
  const announcement = await prisma.announcement.create({
    data: {
      message: announcementBody.message,
      fundraiser: {
        connect: {
          id: announcementBody.fundraiserId,
        },
      },
    },
  });

  return announcement;
};

export const deleteAnnouncement = async (announcementId: string) => {
  const announcement = await prisma.announcement.delete({
    where: {
      id: announcementId,
    },
  });

  return announcement;
};

export const createReferral = async (referralBody: {
  fundraiserId: string;
  referrerId: string;
}) => {
  try {
    const referral = await prisma.referral.create({
      data: {
        fundraiser: { connect: { id: referralBody.fundraiserId } },
        referrer: { connect: { id: referralBody.referrerId } },
      },
      include: {
        referrer: true,
      },
    });

    return referral;
  } catch (error) {
    // Handle unique constraint violation
    if ((error as any).code === "P2002") {
      return null; // Duplicate referral request
    }
    throw error;
  }
};

export const getReferral = async (referralId: string) => {
  const referral = await prisma.referral.findUnique({
    where: { id: referralId },
    include: {
      referrer: true,
      fundraiser: {
        select: {
          organization: {
            select: {
              admins: {
                select: { id: true },
              },
            },
          },
        },
      },
    },
  });

  return referral;
};

export const approveReferral = async (referralId: string) => {
  const referral = await prisma.referral.update({
    where: { id: referralId },
    data: {
      approved: true,
    },
    include: {
      referrer: true,
    },
  });

  return referral;
};

export const deleteReferral = async (referralId: string) => {
  const referral = await prisma.referral.delete({
    where: { id: referralId },
  });

  return referral;
};

export const getReferralWithOrders = async (referralKey: {
  fundraiserId: string;
  referrerId: string;
}) => {
  const referral = await prisma.referral.findUnique({
    where: { fundraiserId_referrerId: referralKey },
    select: {
      approved: true,
      orders: {
        select: {
          paymentStatus: true,
          pickedUp: true,
          items: {
            select: { quantity: true, item: { select: { price: true } } },
          },
        },
      },
    },
  });

  return referral;
};

/** Orders that count toward referral totals (matches seller referrals table). */
export const PAID_OR_PICKED_UP = {
  OR: [{ paymentStatus: "CONFIRMED" as const }, { pickedUp: true }],
};

const fundraiserOrderInclude = {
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
          startsAt: "asc" as const,
        },
      },
    },
  },
  items: {
    select: { quantity: true, item: true },
  },
  referral: {
    include: {
      referrer: true,
    },
  },
};

export const getReferralByFundraiserAndReferrer = async (
  fundraiserId: string,
  referrerId: string
) => {
  return prisma.referral.findUnique({
    where: {
      fundraiserId_referrerId: { fundraiserId, referrerId },
    },
    include: {
      referrer: true,
      fundraiser: {
        select: {
          id: true,
          organizationId: true,
          organization: {
            select: {
              id: true,
              admins: {
                select: { id: true },
              },
            },
          },
        },
      },
    },
  });
};

export const getReferrerOrdersForFundraiser = async (
  fundraiserId: string,
  referrerId: string
) => {
  const referral = await getReferralByFundraiserAndReferrer(
    fundraiserId,
    referrerId
  );
  if (!referral) {
    return null;
  }

  const orders = await prisma.order.findMany({
    where: {
      fundraiserId,
      referralId: referral.id,
    },
    include: fundraiserOrderInclude,
    orderBy: {
      createdAt: "desc",
    },
  });

  return {
    referrer: referral.referrer,
    orders,
    fundraiser: referral.fundraiser,
  };
};

/**
 * Per-fundraiser order counts for referrers in an organization.
 * orderCount is CONFIRMED or picked-up orders (same rule as the seller referrals table); pendingOrderCount is the rest.
 * Optional referrerId scopes to one user; omit for org-wide aggregation (e.g. leaderboard).
 */
export const getReferrerOrderCountsForOrganization = async (
  organizationId: string,
  referrerId?: string
) => {
  const referrals = await prisma.referral.findMany({
    where: {
      fundraiser: { organizationId },
      ...(referrerId ? { referrerId } : {}),
    },
    select: {
      id: true,
      referrerId: true,
      fundraiser: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (referrals.length === 0) {
    return [];
  }

  const referralIds = referrals.map((r) => r.id);
  const [confirmedCounts, pendingCounts] = await Promise.all([
    prisma.order.groupBy({
      by: ["referralId"],
      where: {
        referralId: { in: referralIds },
        ...PAID_OR_PICKED_UP,
      },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["referralId"],
      where: {
        referralId: { in: referralIds },
        NOT: PAID_OR_PICKED_UP,
      },
      _count: { _all: true },
    }),
  ]);

  const confirmedByReferralId = new Map(
    confirmedCounts.map((c) => [c.referralId, c._count._all])
  );
  const pendingByReferralId = new Map(
    pendingCounts.map((c) => [c.referralId, c._count._all])
  );

  return referrals.map((referral) => ({
    fundraiserId: referral.fundraiser.id,
    fundraiserName: referral.fundraiser.name,
    referrerId: referral.referrerId,
    orderCount: confirmedByReferralId.get(referral.id) ?? 0,
    pendingOrderCount: pendingByReferralId.get(referral.id) ?? 0,
  }));
};

export const getFundraiserItemsWithAvailability = async (
  fundraiserId: string
) => {
  const items = await getFundraiserItems(fundraiserId);
  const itemIds = items.map((i) => i.id);
  const confirmedCounts = await getItemsConfirmedCounts(itemIds);

  return items.map((item) => ({
    ...item,
    confirmedCount: confirmedCounts.get(item.id) ?? 0,
    // Manual orders can push the confirmed count past the cap, so floor at 0
    available:
      item.limit !== null
        ? Math.max(0, item.limit - (confirmedCounts.get(item.id) ?? 0))
        : null,
  }));
};

/**
 * Get confirmed quantity sold for a specific item
 * Counts orders that are CONFIRMED or have been picked up
 */
export const getItemConfirmedCount = async (itemId: string): Promise<number> => {
  const result = await prisma.orderItems.aggregate({
    where: {
      itemId,
      order: PAID_OR_PICKED_UP,
    },
    _sum: {
      quantity: true,
    },
  });

  return result._sum.quantity ?? 0;
};

/**
 * Get confirmed counts for multiple items (bulk operation)
 */
export const getItemsConfirmedCounts = async (
  itemIds: string[]
): Promise<Map<string, number>> => {
  if (itemIds.length === 0) {
    return new Map();
  }

  const results = await prisma.orderItems.groupBy({
    by: ["itemId"],
    where: {
      itemId: { in: itemIds },
      order: PAID_OR_PICKED_UP,
    },
    _sum: {
      quantity: true,
    },
  });

  const countsMap = new Map<string, number>();
  itemIds.forEach((id) => countsMap.set(id, 0));
  results.forEach((result) => {
    countsMap.set(result.itemId, result._sum.quantity ?? 0);
  });

  return countsMap;
};

/**
 * Validate that a proposed cap is not below confirmed orders.
 * Published fundraiser cap transition rules are enforced separately.
 */
export const validateCapUpdate = async (
  itemId: string,
  newLimit: number | null
): Promise<{ valid: boolean; reason?: string; confirmedCount?: number }> => {
  if (newLimit === null) {
    return { valid: true };
  }

  const confirmedCount = await getItemConfirmedCount(itemId);
  if (newLimit < confirmedCount) {
    return {
      valid: false,
      reason: `Limit cannot be set below confirmed count. Already sold: ${confirmedCount}`,
      confirmedCount,
    };
  }

  return { valid: true };
};
