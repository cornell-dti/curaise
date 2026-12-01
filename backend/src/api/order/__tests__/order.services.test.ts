import { Decimal } from "decimal.js";
import { prismaMock, createMockUser, createMockOrder } from "../../../__tests__";
import { CreateOrderBody, NetIdSchema, normalizeNetId } from "common";
import {
  createOrder,
  confirmOrderPayment,
  recordOrderPaymentMismatch,
  getUnremindedUnpaidOrders,
  updateOrderReferral,
  InvalidOrderReferralError,
  completeOrderPickup,
  undoOrderPickup,
} from "../order.services";
import { isWithinPickupUndoWindow } from "../order.pickup";
import * as fundraiserServices from "../../fundraiser/fundraiser.services";

jest.mock("../../fundraiser/fundraiser.services");

const orderId = "323e4567-e89b-12d3-a456-426614174000";
const fundraiserId = "423e4567-e89b-12d3-a456-426614174000";

describe("Order Services", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // $transaction just runs the callback against the same mocked client
    prismaMock.$transaction.mockImplementation(((callback: any) =>
      callback(prismaMock)) as any);
  });

  describe("createOrder", () => {
    const itemId = "523e4567-e89b-12d3-a456-426614174000";
    const adminId = "123e4567-e89b-12d3-a456-426614174000";

    beforeEach(() => {
      prismaMock.item.findMany.mockResolvedValue([
        { id: itemId, limit: null, name: "Cookie" },
      ] as any);
      (prismaMock.orderItems.groupBy as unknown as jest.Mock).mockResolvedValue(
        []
      );
      prismaMock.order.create.mockResolvedValue(
        createMockOrder({ id: orderId }) as any
      );
    });

    it("should record the seller-entered buyer on a manual order", async () => {
      await createOrder({
        fundraiserId,
        items: [{ itemId, quantity: 2 }],
        payment_method: "OTHER",
        markAsPickedUp: true,
        buyerName: "Jane Doe",
        buyerNetId: "jd123",
        buyerId: adminId,
      });

      expect(prismaMock.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            buyerName: "Jane Doe",
            buyerNetId: "jd123",
            buyer: { connect: { id: adminId } },
          }),
        })
      );
    });

    describe("when the item is already sold out", () => {
      beforeEach(() => {
        prismaMock.item.findMany.mockResolvedValue([
          { id: itemId, limit: 5, name: "Cookie" },
        ] as any);
        (
          prismaMock.orderItems.groupBy as unknown as jest.Mock
        ).mockResolvedValue([{ itemId, _sum: { quantity: 5 } }]);
      });

      it("should reject a regular order", async () => {
        await expect(
          createOrder({
            fundraiserId,
            items: [{ itemId, quantity: 1 }],
            payment_method: "VENMO",
            buyerId: adminId,
          })
        ).rejects.toThrow("Insufficient stock for Cookie");
        expect(prismaMock.order.create).not.toHaveBeenCalled();
      });

      it("should let a manual order go over the cap", async () => {
        await createOrder({
          fundraiserId,
          items: [{ itemId, quantity: 2 }],
          payment_method: "OTHER",
          markAsPickedUp: true,
          buyerName: "Jane Doe",
          buyerNetId: "jd123",
          buyerId: adminId,
          allowOverLimit: true,
        });

        expect(prismaMock.order.create).toHaveBeenCalled();
      });
    });

    it("should leave buyer details empty for a regular order", async () => {
      await createOrder({
        fundraiserId,
        items: [{ itemId, quantity: 1 }],
        payment_method: "VENMO",
        buyerId: adminId,
      });

      expect(prismaMock.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            buyerName: undefined,
            buyerNetId: undefined,
          }),
        })
      );
    });
  });

  describe("pickedUpAt", () => {
    const itemId = "523e4567-e89b-12d3-a456-426614174000";
    const now = new Date("2026-12-01T12:00:00.000Z");

    beforeEach(() => {
      jest.useFakeTimers({ now, doNotFake: ["nextTick", "setImmediate"] });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("createOrder stamps pickedUpAt only when marked as picked up", async () => {
      prismaMock.item.findMany.mockResolvedValue([
        { id: itemId, limit: null, name: "Cookie" },
      ] as any);
      (prismaMock.orderItems.groupBy as unknown as jest.Mock).mockResolvedValue(
        []
      );
      prismaMock.order.create.mockResolvedValue(
        createMockOrder({ id: orderId }) as any
      );
      const base = {
        fundraiserId,
        items: [{ itemId, quantity: 1 }],
        payment_method: "OTHER" as const,
        buyerId: "123e4567-e89b-12d3-a456-426614174000",
      };

      await createOrder({ ...base, markAsPickedUp: true });
      expect(prismaMock.order.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ pickedUp: true, pickedUpAt: now }),
        })
      );

      await createOrder(base);
      expect(prismaMock.order.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ pickedUp: false, pickedUpAt: null }),
        })
      );
    });

    it("completeOrderPickup stamps pickedUpAt", async () => {
      prismaMock.order.findUnique.mockResolvedValue({
        id: orderId,
        paymentStatus: "CONFIRMED",
        pickedUp: false,
        buyerName: null,
        items: [],
      } as any);
      prismaMock.order.update.mockResolvedValue({
        ...createMockOrder({ id: orderId, pickedUp: true, pickedUpAt: now }),
        fundraiser: { id: fundraiserId },
        items: [],
      } as any);

      await completeOrderPickup(orderId);

      expect(prismaMock.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { pickedUp: true, pickedUpAt: now },
        })
      );
    });

    it("undoOrderPickup ignores updatedAt and uses pickedUpAt", async () => {
      // Referrer edited just now (updatedAt), but picked up an hour ago.
      prismaMock.order.findUnique.mockResolvedValue({
        id: orderId,
        pickedUp: true,
        pickedUpAt: new Date(now.getTime() - 60 * 60_000),
        updatedAt: now,
        fundraiser: { id: fundraiserId },
        paymentStatus: "CONFIRMED",
      } as any);

      await expect(undoOrderPickup(orderId)).resolves.toBeNull();
      expect(prismaMock.order.update).not.toHaveBeenCalled();
    });

    it("isWithinPickupUndoWindow is true up to one minute after pickup", () => {
      const nowMs = now.getTime();
      expect(isWithinPickupUndoWindow(new Date(nowMs - 30_000), nowMs)).toBe(true);
      expect(isWithinPickupUndoWindow(new Date(nowMs - 60_000), nowMs)).toBe(true);
      expect(isWithinPickupUndoWindow(new Date(nowMs - 60_001), nowMs)).toBe(false);
      expect(isWithinPickupUndoWindow(null, nowMs)).toBe(false);
    });
  });

  describe("CreateOrderBody buyer fields", () => {
    const body = {
      fundraiserId,
      items: [{ itemId: "523e4567-e89b-12d3-a456-426614174000", quantity: 1 }],
      payment_method: "OTHER" as const,
    };

    it("should normalize the NetID", () => {
      const parsed = CreateOrderBody.parse({
        ...body,
        buyerName: " Jane Doe ",
        buyerNetId: " JD123 ",
      });

      expect(parsed.buyerName).toBe("Jane Doe");
      expect(parsed.buyerNetId).toBe("jd123");
    });

    it.each([
      [{ buyerName: "Jane Doe" }],
      [{ buyerNetId: "jd123" }],
      [{ buyerName: "Jane Doe", buyerNetId: "jd123@cornell.edu" }],
    ])("should reject incomplete or invalid buyer details (%o)", (fields) => {
      expect(CreateOrderBody.safeParse({ ...body, ...fields }).success).toBe(
        false
      );
    });
  });

  describe("normalizeNetId", () => {
    it.each([
      ["jd123", "jd123"],
      [" JD123 ", "jd123"],
      ["jd123@cornell.edu", "jd123"],
      [" JD123@Cornell.EDU ", "jd123"],
    ])("should turn %p into a valid NetID", (input, expected) => {
      const netId = normalizeNetId(input);

      expect(netId).toBe(expected);
      expect(NetIdSchema.safeParse(netId).success).toBe(true);
    });

    it.each(["jd123@gmail.com", "jdoe7@ithaca.edu"])(
      "should not accept a non-Cornell email (%p)",
      (input) => {
        expect(NetIdSchema.safeParse(normalizeNetId(input)).success).toBe(
          false
        );
      }
    );
  });

  describe("confirmOrderPayment", () => {
    it("should throw when the order doesn't exist", async () => {
      prismaMock.order.findUnique.mockResolvedValue(null);

      await expect(confirmOrderPayment(orderId)).rejects.toThrow(
        "Order not found"
      );
    });

    it.each([
      [undefined, { paymentStatus: "CONFIRMED" as const }],
      [
        "VENMO" as const,
        { paymentStatus: "CONFIRMED" as const, paymentMethod: "VENMO" as const },
      ],
    ])(
      "should confirm the order, refreshing the cache (paymentMethod=%s)",
      async (paymentMethod, expectedData) => {
        prismaMock.order.findUnique.mockResolvedValue({
          ...createMockOrder({ id: orderId }),
          items: [],
        } as any);
        const confirmedOrder = {
          ...createMockOrder({ id: orderId, ...expectedData }),
          buyer: createMockUser(),
          fundraiser: { id: fundraiserId },
        };
        prismaMock.order.update.mockResolvedValue(confirmedOrder as any);

        const result = await confirmOrderPayment(orderId, paymentMethod);

        expect(prismaMock.order.update).toHaveBeenCalledWith(
          expect.objectContaining({ where: { id: orderId }, data: expectedData })
        );
        expect(result).toEqual(confirmedOrder);
        expect(
          fundraiserServices.updateCacheForOrderConfirmation
        ).toHaveBeenCalledWith(fundraiserId, confirmedOrder);
      }
    );

    it("should not update or re-count the cache when the order is already confirmed", async () => {
      prismaMock.order.findUnique.mockResolvedValue({
        ...createMockOrder({ id: orderId, paymentStatus: "CONFIRMED" }),
        items: [],
      } as any);
      const existingOrder = {
        ...createMockOrder({ id: orderId, paymentStatus: "CONFIRMED" }),
        buyer: createMockUser(),
        fundraiser: { id: fundraiserId },
      };
      prismaMock.order.findUniqueOrThrow.mockResolvedValue(existingOrder as any);

      const result = await confirmOrderPayment(orderId, "VENMO");

      expect(result).toEqual(existingOrder);
      expect(prismaMock.order.update).not.toHaveBeenCalled();
      expect(
        fundraiserServices.updateCacheForOrderConfirmation
      ).not.toHaveBeenCalled();
    });

    it("should reject when a limited item is already sold out", async () => {
      prismaMock.order.findUnique.mockResolvedValue({
        ...createMockOrder({ id: orderId }),
        items: [{ itemId: "item-1", quantity: 1 }],
      } as any);
      prismaMock.item.findMany.mockResolvedValue([
        { id: "item-1", limit: 1, name: "Limited Item" } as any,
      ]);
      (prismaMock.orderItems.groupBy as jest.Mock).mockResolvedValue([
        { itemId: "item-1", _sum: { quantity: 1 } },
      ]);

      await expect(confirmOrderPayment(orderId)).rejects.toThrow(
        "Insufficient stock for Limited Item"
      );
      expect(prismaMock.order.update).not.toHaveBeenCalled();
    });
  });

  describe("recordOrderPaymentMismatch", () => {
    it("should store the paid amount and a mismatch timestamp", async () => {
      const mismatchedOrder = {
        ...createMockOrder({ id: orderId }),
        buyer: createMockUser(),
        fundraiser: { id: fundraiserId, name: "Test Fundraiser" },
      };
      prismaMock.order.update.mockResolvedValue(mismatchedOrder as any);

      const result = await recordOrderPaymentMismatch(
        orderId,
        new Decimal("15.50")
      );

      expect(prismaMock.order.update).toHaveBeenCalledWith({
        where: { id: orderId },
        data: { paidAmount: "15.50", paymentMismatchAt: expect.any(Date) },
        include: {
          buyer: true,
          fundraiser: { select: { id: true, name: true } },
        },
      });
      expect(result).toEqual(mismatchedOrder);
    });
  });

  describe("updateOrderReferral", () => {
    const adminId = "123e4567-e89b-12d3-a456-426614174000";
    const referralId = "623e4567-e89b-12d3-a456-426614174000";
    const otherReferralId = "623e4567-e89b-12d3-a456-426614174001";

    const mockExistingOrder = (currentReferralId: string | null) =>
      prismaMock.order.findUnique.mockResolvedValue({
        id: orderId,
        fundraiserId,
        referralId: currentReferralId,
      } as any);

    const mockReferral = (
      referral: { fundraiserId: string; approved: boolean } | null
    ) => prismaMock.referral.findUnique.mockResolvedValue(referral as any);

    beforeEach(() => {
      prismaMock.order.update.mockResolvedValue(
        createMockOrder({ id: orderId }) as any
      );
      prismaMock.order.findUniqueOrThrow.mockResolvedValue(
        createMockOrder({ id: orderId }) as any
      );
    });

    it("should attach a referrer to an order that had none and record who did it", async () => {
      mockExistingOrder(null);
      mockReferral({ fundraiserId, approved: true });

      await updateOrderReferral(orderId, referralId, adminId);

      expect(prismaMock.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: orderId },
          data: {
            referral: { connect: { id: referralId } },
            referralUpdatedAt: expect.any(Date),
            referralUpdatedBy: { connect: { id: adminId } },
          },
        })
      );
    });

    it("should change an existing referrer to another one", async () => {
      mockExistingOrder(otherReferralId);
      mockReferral({ fundraiserId, approved: true });

      await updateOrderReferral(orderId, referralId, adminId);

      expect(prismaMock.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            referral: { connect: { id: referralId } },
          }),
        })
      );
    });

    it("should clear the referrer when referralId is null", async () => {
      mockExistingOrder(referralId);

      await updateOrderReferral(orderId, null, adminId);

      expect(prismaMock.referral.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            referral: { disconnect: true },
            referralUpdatedBy: { connect: { id: adminId } },
          }),
        })
      );
    });

    it("should not touch the order or audit fields when the referrer is unchanged", async () => {
      mockExistingOrder(referralId);
      mockReferral({ fundraiserId, approved: true });

      await updateOrderReferral(orderId, referralId, adminId);

      expect(prismaMock.order.update).not.toHaveBeenCalled();
      expect(prismaMock.order.findUniqueOrThrow).toHaveBeenCalled();
    });

    it("should leave a checkout referrer that is still pending approval in place when unchanged", async () => {
      mockExistingOrder(referralId);
      mockReferral({ fundraiserId, approved: false });

      await expect(
        updateOrderReferral(orderId, referralId, adminId)
      ).resolves.toBeDefined();
      expect(prismaMock.order.update).not.toHaveBeenCalled();
    });

    it("should not touch the order when clearing an order that has no referrer", async () => {
      mockExistingOrder(null);

      await updateOrderReferral(orderId, null, adminId);

      expect(prismaMock.order.update).not.toHaveBeenCalled();
    });

    it.each([
      [
        "belongs to another fundraiser",
        { fundraiserId: "999e4567-e89b-12d3-a456-426614174000", approved: true },
        "Referrer is not part of this fundraiser",
      ],
      ["does not exist", null, "Referrer is not part of this fundraiser"],
      [
        "has not been approved",
        { fundraiserId, approved: false },
        "Referrer has not been approved",
      ],
    ])(
      "should reject a referral that %s",
      async (_, referral, expectedMessage) => {
        mockExistingOrder(null);
        mockReferral(referral);

        const promise = updateOrderReferral(orderId, referralId, adminId);

        await expect(promise).rejects.toBeInstanceOf(InvalidOrderReferralError);
        await expect(promise).rejects.toThrow(expectedMessage);
        expect(prismaMock.order.update).not.toHaveBeenCalled();
      }
    );

    it("should reject when the order does not exist", async () => {
      prismaMock.order.findUnique.mockResolvedValue(null);

      await expect(
        updateOrderReferral(orderId, referralId, adminId)
      ).rejects.toThrow("Order not found");
      expect(prismaMock.order.update).not.toHaveBeenCalled();
    });
  });

  describe("getUnremindedUnpaidOrders", () => {
    it("should exclude orders already flagged with a payment mismatch", async () => {
      prismaMock.order.findMany.mockResolvedValue([]);

      await getUnremindedUnpaidOrders();

      expect(prismaMock.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            paymentStatus: "PENDING",
            paymentMethod: "VENMO",
            paymentMismatchAt: null,
          }),
        })
      );
    });
  });
});
