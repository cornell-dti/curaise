import { z } from "zod";
import { NetIdSchema, UserSchema } from "./user";
import { BasicFundraiserSchema, ReferralSchema } from "./fundraiser";
import { CompleteItemSchema } from "./item";
import { MoneySchema } from "./decimal";

export const BasicOrderSchema = z.object({
  id: z.string().uuid(),
  paymentMethod: z.enum(["VENMO", "ZELLE", "OTHER"]),
  paymentStatus: z.enum(["UNVERIFIABLE", "PENDING", "CONFIRMED"]),
  pickedUp: z.boolean(),
  paidAmount: MoneySchema.nullish(),
  paymentMismatchAt: z.coerce.date().nullish(),
  buyerName: z.string().nullish(),
  buyerNetId: z.string().nullish(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),

  buyer: UserSchema,
  fundraiser: BasicFundraiserSchema,
  referral: ReferralSchema.nullish(),
  // Set when a fundraiser admin changed the referrer after checkout
  referralUpdatedAt: z.coerce.date().nullish(),
  referralUpdatedBy: UserSchema.nullish(),
});

export const CompleteOrderSchema = BasicOrderSchema.extend({
  items: z.array(
    z.object({
      quantity: z.number().int().positive(),
      item: CompleteItemSchema,
    })
  ),
});

export const ReferrerOrdersResponseSchema = z.object({
  referrer: UserSchema,
  orders: CompleteOrderSchema.array(),
});

type CompleteOrder = z.infer<typeof CompleteOrderSchema>;

export type ReferralOrder = Pick<CompleteOrder, "paymentStatus" | "pickedUp"> & {
  items: {
    quantity: number;
    item: Pick<CompleteOrder["items"][number]["item"], "price">;
  }[];
};

export const isConfirmedOrder = (
  order: Pick<CompleteOrder, "paymentStatus" | "pickedUp">,
) => order.paymentStatus === "CONFIRMED" || order.pickedUp;

export const getReferralQuantities = (orders: ReferralOrder[]) => {
  const countedOrders = orders.filter(isConfirmedOrder);
  const amountRaised = countedOrders.reduce(
    (total, order) =>
      total +
      order.items.reduce(
        (sum, { item, quantity }) => sum + Number(item.price) * quantity,
        0,
      ),
    0,
  );

  return {
    orderCount: countedOrders.length,
    amountRaised,
    attributedOrderCount: orders.length,
  };
};

// CRUD BODIES:

// null clears the referrer
export const UpdateOrderReferralBody = z.object({
  referralId: z.string().uuid().nullable(),
});

export const CreateOrderBody = z.object({
  fundraiserId: z.string().uuid(),
  items: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  payment_method: z.enum(["VENMO", "ZELLE", "OTHER"]),
  referralId: z.string().uuid().optional(),
  markAsPickedUp: z.boolean().optional(),
  // Seller-entered buyer for manual orders (Zelle, cash, on someone's behalf)
  buyerName: z.string().trim().min(1).max(255).optional(),
  buyerNetId: NetIdSchema.optional(),
}).superRefine((body, ctx) => {
  if ((body.buyerName === undefined) !== (body.buyerNetId === undefined)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Buyer name and NetID must be provided together",
      path: [body.buyerName === undefined ? "buyerName" : "buyerNetId"],
    });
  }

  const seenItemIds = new Set<string>();

  body.items.forEach((item, index) => {
    if (seenItemIds.has(item.itemId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate items are not allowed in a single order",
        path: ["items", index, "itemId"],
      });
      return;
    }

    seenItemIds.add(item.itemId);
  });
});
