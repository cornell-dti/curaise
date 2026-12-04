import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { getItemStats } from "@/app/seller/fundraiser/[id]/analytics/components/insights";
import {
  computeProfit,
  formatMoney,
  getProfitBreakdown,
  hasCompleteCostData,
  profitGoalProgress,
} from "./profit";

describe("profitGoalProgress", () => {
  it("reports progress toward the goal", () => {
    expect(profitGoalProgress(25, 100)).toEqual({ percentage: 25, remaining: 75 });
  });

  it("caps at 100% once the goal is passed", () => {
    expect(profitGoalProgress(150, 100)).toEqual({ percentage: 100, remaining: 0 });
  });

  it("floors at 0% when costs exceed revenue", () => {
    expect(profitGoalProgress(-20, 100)).toEqual({ percentage: 0, remaining: 120 });
  });

  it("handles a missing goal", () => {
    expect(profitGoalProgress(50, null)).toEqual({ percentage: 0, remaining: 0 });
    expect(profitGoalProgress(50, NaN)).toEqual({ percentage: 0, remaining: 0 });
  });
});

describe("formatMoney", () => {
  it("formats positive and negative amounts", () => {
    expect(formatMoney(12.5)).toBe("$12.50");
    expect(formatMoney(-3)).toBe("-$3.00");
  });
});

describe("hasCompleteCostData", () => {
  it("is true when fundraiser expenses are set, even if items lack unit costs", () => {
    expect(hasCompleteCostData(0, [{ unitCost: null }])).toBe(true);
  });

  it("is true when every item has a unit cost", () => {
    expect(hasCompleteCostData(null, [{ unitCost: 1 }, { unitCost: 0 }])).toBe(true);
  });

  it("is false when no expenses and any item lacks a unit cost", () => {
    expect(hasCompleteCostData(null, [{ unitCost: 1 }, { unitCost: null }])).toBe(false);
  });

  it("is false when there are no items and no expenses", () => {
    expect(hasCompleteCostData(null, [])).toBe(false);
  });
});

describe("computeProfit", () => {
  it("subtracts item costs and expenses from revenue", () => {
    expect(
      computeProfit({ revenue: 100, itemCost: 30.5, expenses: 20, hasCostData: true }),
    ).toBe(49.5);
  });

  it("returns null instead of an estimate without cost data", () => {
    expect(
      computeProfit({ revenue: 100, itemCost: 0, expenses: null, hasCostData: false }),
    ).toBeNull();
  });

  it("can be negative when costs exceed revenue", () => {
    expect(
      computeProfit({ revenue: 10, itemCost: 0, expenses: 25, hasCostData: true }),
    ).toBe(-15);
  });

  it("rounds to cents", () => {
    expect(
      computeProfit({ revenue: 0.3, itemCost: 0.1, expenses: 0.1, hasCostData: true }),
    ).toBe(0.1);
  });
});

// Built through the analytics page's own getItemStats so the split between
// confirmed (paid or picked up) and pending orders is the real one.
describe("getProfitBreakdown", () => {
  const item = (id: string, price: number) => ({
    id,
    name: id,
    price: new Decimal(price),
    limit: null,
  });
  const cookie = item("cookie", 3);
  const shirt = item("shirt", 20);

  type Line = { quantity: number; item: ReturnType<typeof item> };
  const confirmed = (...items: Line[]) => ({
    paymentStatus: "CONFIRMED" as const,
    pickedUp: false,
    items,
  });
  const pickedUp = (...items: Line[]) => ({
    paymentStatus: "PENDING" as const,
    pickedUp: true,
    items,
  });
  const pending = (...items: Line[]) => ({
    paymentStatus: "PENDING" as const,
    pickedUp: false,
    items,
  });

  const breakdown = (
    orders: Array<ReturnType<typeof confirmed> | ReturnType<typeof pending>>,
    costs: {
      expenses: number | null;
      unitCosts: Record<string, number | null>;
    },
    items = [cookie, shirt],
  ) =>
    getProfitBreakdown(getItemStats(items, orders), {
      expenses: costs.expenses,
      items: items.map(({ id }) => ({ id, unitCost: costs.unitCosts[id] ?? null })),
    });

  it("counts paid or picked-up orders as confirmed and the rest as pending", () => {
    const result = breakdown(
      [
        confirmed({ quantity: 4, item: cookie }), // 12 revenue, 4 cost
        pickedUp({ quantity: 1, item: shirt }), // 20 revenue, 8 cost
        pending({ quantity: 10, item: shirt }), // 200 revenue, 80 cost
      ],
      { expenses: 10, unitCosts: { cookie: 1, shirt: 8 } },
    );

    expect(result).toEqual({ confirmed: 10, pending: 120 }); // 32 - 12 - 10; 200 - 80
  });

  it("takes expenses off the confirmed side only, never twice", () => {
    const result = breakdown([pending({ quantity: 2, item: cookie })], {
      expenses: 10,
      unitCosts: { cookie: 1, shirt: 8 },
    });

    expect(result).toEqual({ confirmed: -10, pending: 4 });
  });

  it("returns null (no 20% estimate) when the seller hasn't entered costs", () => {
    expect(
      breakdown([confirmed({ quantity: 10, item: cookie })], {
        expenses: null,
        unitCosts: {},
      }),
    ).toBeNull();
  });

  it("returns null when only some items have unit costs and no expenses", () => {
    expect(
      breakdown([confirmed({ quantity: 2, item: cookie })], {
        expenses: null,
        unitCosts: { cookie: 1 },
      }),
    ).toBeNull();
  });

  it("treats items without unit costs as covered by expenses", () => {
    expect(
      breakdown([confirmed({ quantity: 10, item: cookie })], {
        expenses: 5,
        unitCosts: {},
      }),
    ).toEqual({ confirmed: 25, pending: 0 });
  });

  it("counts a unit cost of zero as entered", () => {
    expect(
      breakdown(
        [confirmed({ quantity: 2, item: cookie })],
        { expenses: null, unitCosts: { cookie: 0 } },
        [cookie],
      ),
    ).toEqual({ confirmed: 6, pending: 0 });
  });

  it("uses current unit costs, so past orders reflect edited costs", () => {
    const orders = [confirmed({ quantity: 10, item: cookie })];
    const before = breakdown(orders, { expenses: null, unitCosts: { cookie: 1 } }, [cookie]);
    const after = breakdown(orders, { expenses: null, unitCosts: { cookie: 2 } }, [cookie]);

    expect(before?.confirmed).toBe(20);
    expect(after?.confirmed).toBe(10);
  });

  it("reports a loss when costs exceed revenue", () => {
    expect(
      breakdown(
        [confirmed({ quantity: 2, item: item("pin", 5) })],
        { expenses: 25, unitCosts: {} },
        [item("pin", 5)],
      ),
    ).toEqual({ confirmed: -15, pending: 0 });
  });
});
