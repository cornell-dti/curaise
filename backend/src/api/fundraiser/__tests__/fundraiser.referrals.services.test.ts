import { prismaMock } from "../../../__tests__";
import {
  getReferrerOrderCountsForOrganization,
  getReferrerOrdersForFundraiser,
} from "../fundraiser.services";

const fundraiserId = "423e4567-e89b-12d3-a456-426614174000";
const otherFundraiserId = "423e4567-e89b-12d3-a456-426614174001";
const referrerId = "523e4567-e89b-12d3-a456-426614174000";
const referralId = "623e4567-e89b-12d3-a456-426614174000";
const otherReferralId = "623e4567-e89b-12d3-a456-426614174001";
const organizationId = "223e4567-e89b-12d3-a456-426614174000";

describe("Referrer services", () => {
  describe("getReferrerOrdersForFundraiser", () => {
    it("returns null when this person has no referral on the fundraiser", async () => {
      prismaMock.referral.findUnique.mockResolvedValue(null);

      const result = await getReferrerOrdersForFundraiser(
        fundraiserId,
        referrerId
      );

      expect(result).toBeNull();
      expect(prismaMock.order.findMany).not.toHaveBeenCalled();
    });

    it("loads every order for that referral, pending ones included", async () => {
      prismaMock.referral.findUnique.mockResolvedValue({
        id: referralId,
        referrer: { id: referrerId, name: "Ada", email: "ada@cornell.edu" },
        fundraiser: { id: fundraiserId, organization: { id: organizationId, admins: [] } },
      } as any);
      prismaMock.order.findMany.mockResolvedValue([] as any);

      await getReferrerOrdersForFundraiser(fundraiserId, referrerId);

      expect(prismaMock.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            fundraiserId,
            referralId,
          },
          orderBy: { createdAt: "desc" },
        })
      );
    });
  });

  describe("getReferrerOrderCountsForOrganization", () => {
    it("returns an empty list when the referrer has no referrals in the org", async () => {
      prismaMock.referral.findMany.mockResolvedValue([]);

      const result = await getReferrerOrderCountsForOrganization(
        organizationId,
        referrerId
      );

      expect(result).toEqual([]);
    });

    it("counts confirmed and pending orders and keeps fundraisers with zero", async () => {
      prismaMock.referral.findMany.mockResolvedValue([
        {
          fundraiser: { id: fundraiserId, name: "Cookies" },
          orders: [
            { paymentStatus: "CONFIRMED", pickedUp: false },
            { paymentStatus: "PENDING", pickedUp: true },
            { paymentStatus: "PENDING", pickedUp: false },
          ],
        },
        {
          fundraiser: { id: otherFundraiserId, name: "Bake sale" },
          orders: [],
        },
      ] as any);

      const result = await getReferrerOrderCountsForOrganization(
        organizationId,
        referrerId
      );

      expect(prismaMock.referral.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            fundraiser: { organizationId },
            referrerId,
          },
        })
      );
      expect(result).toEqual([
        {
          fundraiserId,
          fundraiserName: "Cookies",
          orderCount: 2,
          pendingOrderCount: 1,
        },
        {
          fundraiserId: otherFundraiserId,
          fundraiserName: "Bake sale",
          orderCount: 0,
          pendingOrderCount: 0,
        },
      ]);
    });
  });
});
