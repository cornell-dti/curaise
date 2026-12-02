import {
  isConfirmedOrder,
  type CompleteOrderSchema,
  type ReferralSchema,
} from "common";
import type { z } from "zod";

type Referral = z.infer<typeof ReferralSchema>;
type PaymentStatus = z.infer<typeof CompleteOrderSchema>["paymentStatus"];

// The subset of an order needed to credit it to a referrer
export interface ReferralStatsOrder {
  referral?: { id: string } | null;
  paymentStatus: PaymentStatus;
  pickedUp: boolean;
  // Parsed orders carry Decimal prices; Number() reads them via valueOf
  items: {
    quantity: number;
    item: { price: string | number | { valueOf(): string | number } };
  }[];
}

export interface ReferralWithStats extends Referral {
  // Credited orders that are paid or picked up
  orderCount: number;
  amountRaised: number;
  // Credited orders that are neither paid nor picked up yet
  pendingOrderCount: number;
  pendingAmount: number;
  totalAmount: number;
  // Every order credited to this referrer, including unpaid ones
  attributedOrderCount: number;
}

const orderTotal = (order: ReferralStatsOrder) =>
  order.items.reduce(
    (sum, { item, quantity }) => sum + Number(item.price) * quantity,
    0,
  );

const sumTotals = (orders: ReferralStatsOrder[]) =>
  orders.reduce((total, order) => total + orderTotal(order), 0);

// Counts are derived from each order's current referral, so changing an
// order's referrer (at checkout or later by an admin) moves its credit.
export function computeReferralStats(
  referrals: Referral[],
  orders: ReferralStatsOrder[],
): ReferralWithStats[] {
  return referrals.map((referral) => {
    const attributedOrders = orders.filter(
      (order) => order.referral?.id === referral.id,
    );
    const confirmedOrders = attributedOrders.filter(isConfirmedOrder);
    const pendingOrders = attributedOrders.filter(
      (order) => !isConfirmedOrder(order),
    );
    const amountRaised = sumTotals(confirmedOrders);
    const pendingAmount = sumTotals(pendingOrders);

    return {
      ...referral,
      orderCount: confirmedOrders.length,
      amountRaised,
      pendingOrderCount: pendingOrders.length,
      pendingAmount,
      totalAmount: amountRaised + pendingAmount,
      attributedOrderCount: attributedOrders.length,
    };
  });
}
