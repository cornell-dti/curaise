// Profit is computed from seller-entered costs (see getProfitBreakdown). It is null when
// the seller hasn't entered enough cost data; we never show an estimate.

export type ProfitGoalProgress = {
  // Share of the goal reached, clamped to [0, 100] so losses and overshoot
  // still render as a valid ring
  percentage: number;
  remaining: number;
};

export function profitGoalProgress(
  profit: number,
  goalAmount: number | null | undefined,
): ProfitGoalProgress {
  const goal = goalAmount && goalAmount > 0 ? goalAmount : 0;
  const percentage =
    goal > 0 ? Math.min(Math.max((profit / goal) * 100, 0), 100) : 0;
  return { percentage, remaining: Math.max(goal - profit, 0) };
}

export function formatMoney(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

const roundMoney = (value: number) => Math.round(value * 100) / 100;

/**
 * Whether the seller has entered enough cost data to compute a real profit.
 * Either a fundraiser-level expenses total is set (items without a unit cost
 * are then assumed to be covered by it), or every item has a unit cost.
 */
export const hasCompleteCostData = (
  expenses: number | null,
  items: Array<{ unitCost: unknown }>,
) =>
  expenses !== null ||
  (items.length > 0 && items.every((item) => item.unitCost != null));

/**
 * Profit from seller-entered costs, or null if costs aren't entered.
 * profit = revenue - sum(quantity * unitCost) - expenses
 */
export const computeProfit = ({
  revenue,
  itemCost,
  expenses,
  hasCostData,
}: {
  revenue: number;
  itemCost: number;
  expenses: number | null;
  hasCostData: boolean;
}): number | null =>
  hasCostData ? roundMoney(revenue - itemCost - (expenses ?? 0)) : null;

export type FundraiserCostInput = {
  expenses: number | null;
  items: Array<{ id: string; unitCost: number | null }>;
};

type ItemUnits = {
  id: string;
  price: number;
  confirmed: number;
  pending: number;
};

/**
 * Splits profit into the confirmed (paid or picked up) part and the extra
 * profit pending orders would add. Expenses are already spent, so they come
 * off the confirmed side only; each dollar of cost is subtracted once.
 * Null when the seller hasn't entered costs: we never show an estimate.
 */
export function getProfitBreakdown(
  itemStats: ItemUnits[],
  costs: FundraiserCostInput,
): { confirmed: number; pending: number } | null {
  if (!hasCompleteCostData(costs.expenses, costs.items)) {
    return null;
  }
  const unitCostById = new Map(
    costs.items.map((item) => [item.id, item.unitCost ?? 0]),
  );
  const totals = (units: (stat: ItemUnits) => number) =>
    itemStats.reduce(
      (sum, stat) => ({
        revenue: sum.revenue + units(stat) * stat.price,
        itemCost: sum.itemCost + units(stat) * (unitCostById.get(stat.id) ?? 0),
      }),
      { revenue: 0, itemCost: 0 },
    );
  const confirmed = totals((stat) => stat.confirmed);
  const pending = totals((stat) => stat.pending);

  return {
    confirmed: computeProfit({ ...confirmed, expenses: costs.expenses, hasCostData: true })!,
    pending: computeProfit({ ...pending, expenses: null, hasCostData: true })!,
  };
}
