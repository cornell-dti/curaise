import {
  getReferralQuantities,
  isConfirmedOrder,
  type ReferralOrder,
  type ReferralSchema,
} from "common";
import type { z } from "zod";

type Referral = z.infer<typeof ReferralSchema>;

// The subset of an order needed to credit it to a referrer
export type ReferralStatsOrder = ReferralOrder & {
  referral?: { id: string } | null;
};

export interface ReferralWithQuantities extends Referral {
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

// Counts are derived from each order's current referral, so changing an
// order's referrer (at checkout or later by an admin) moves its credit.
export function computeReferralStats(
  referrals: Referral[],
  orders: ReferralStatsOrder[],
): ReferralWithQuantities[] {
  return referrals.map((referral) => {
    const attributedOrders = orders.filter(
      (order) => order.referral?.id === referral.id,
    );
    const quantities = getReferralQuantities(attributedOrders);
    const pendingOrders = attributedOrders.filter(
      (order) => !isConfirmedOrder(order),
    );
    const pendingAmount = pendingOrders.reduce(
      (total, order) => total + orderTotal(order),
      0,
    );

    return {
      ...referral,
      ...quantities,
      pendingOrderCount: pendingOrders.length,
      pendingAmount,
      totalAmount: quantities.amountRaised + pendingAmount,
    };
  });
}
