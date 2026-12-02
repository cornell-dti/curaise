import { Decimal } from "decimal.js";
import { prismaMock } from "../../../__tests__";
import {
  createFundraiserItem,
  getFundraiserCosts,
  updateFundraiser,
  updateFundraiserItem,
} from "../fundraiser.services";

const fundraiserId = "423e4567-e89b-12d3-a456-426614174000";
const cookieId = "523e4567-e89b-12d3-a456-426614174000";

// Profit itself is computed in the browser from the shared order list; see
// frontend/src/lib/profit.test.ts. The backend only stores and serves costs.
describe("Fundraiser costs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getFundraiserCosts", () => {
    it("selects only expenses and each item's unit cost, oldest item first", async () => {
      const costs = {
        expenses: new Decimal(10),
        items: [{ id: cookieId, unitCost: new Decimal(1) }],
      };
      prismaMock.fundraiser.findUnique.mockResolvedValue(costs as any);

      await expect(getFundraiserCosts(fundraiserId)).resolves.toEqual(costs);
      expect(prismaMock.fundraiser.findUnique).toHaveBeenCalledWith({
        where: { id: fundraiserId },
        select: {
          expenses: true,
          items: {
            select: { id: true, unitCost: true },
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });

    it("returns null for a missing fundraiser", async () => {
      prismaMock.fundraiser.findUnique.mockResolvedValue(null);
      await expect(getFundraiserCosts(fundraiserId)).resolves.toBeNull();
    });
  });

  describe("persisting costs", () => {
    it("stores a unit cost when creating an item, defaulting to null", async () => {
      prismaMock.item.create.mockResolvedValue({} as any);
      const base = {
        fundraiserId,
        name: "Cookie",
        description: "",
        price: new Decimal(3),
        offsale: false,
        category: "DESSERTS" as const,
      };

      await createFundraiserItem({ ...base, unitCost: new Decimal(1.25) });
      expect(prismaMock.item.create.mock.calls[0][0].data.unitCost).toEqual(new Decimal(1.25));

      await createFundraiserItem(base);
      expect(prismaMock.item.create.mock.calls[1][0].data.unitCost).toBeNull();
    });

    it("leaves unit cost unchanged when omitted and clears it when null", async () => {
      prismaMock.item.update.mockResolvedValue({} as any);
      const base = {
        itemId: cookieId,
        name: "Cookie",
        description: "",
        price: new Decimal(3),
        offsale: false,
        category: "DESSERTS" as const,
      };

      await updateFundraiserItem(base);
      expect(prismaMock.item.update.mock.calls[0][0].data.unitCost).toBeUndefined();

      await updateFundraiserItem({ ...base, unitCost: null });
      expect(prismaMock.item.update.mock.calls[1][0].data.unitCost).toBeNull();
    });

    it("leaves expenses unchanged when omitted and clears them when null", async () => {
      prismaMock.fundraiser.update.mockResolvedValue({} as any);
      const base = {
        fundraiserId,
        name: "Bake Sale",
        description: "",
        imageUrls: [],
        buyingStartsAt: new Date(),
        buyingEndsAt: new Date(),
      };

      await updateFundraiser(base);
      expect(prismaMock.fundraiser.update.mock.calls[0][0].data.expenses).toBeUndefined();

      await updateFundraiser({ ...base, expenses: null });
      expect(prismaMock.fundraiser.update.mock.calls[1][0].data.expenses).toBeNull();

      await updateFundraiser({ ...base, expenses: new Decimal(40) });
      expect(prismaMock.fundraiser.update.mock.calls[2][0].data.expenses).toEqual(new Decimal(40));
    });
  });
});
