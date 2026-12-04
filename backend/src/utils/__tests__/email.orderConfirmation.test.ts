import {
  createMockOrder,
  createMockOrganization,
  createMockUser,
} from "../../__tests__";

const mockCreate = jest.fn().mockResolvedValue({ id: "msg-1" });
jest.mock("mailgun.js", () =>
  jest.fn().mockImplementation(() => ({
    client: () => ({ messages: { create: mockCreate } }),
  })),
);

import { sendOrderConfirmation } from "../email";

const order = (paymentMethod: "VENMO" | "ZELLE" | "OTHER") =>
  ({
    ...createMockOrder({ paymentMethod, paymentStatus: "UNVERIFIABLE" }),
    buyer: createMockUser(),
    fundraiser: {
      id: "423e4567-e89b-12d3-a456-426614174000",
      name: "Bake Sale",
      description: "",
      published: true,
      buyingStartsAt: new Date("2026-01-01"),
      buyingEndsAt: new Date("2026-02-01"),
      imageUrls: [],
      pickupEvents: [],
      organization: createMockOrganization(),
    },
    referral: null,
  }) as any;

const sentMessage = () => mockCreate.mock.calls[0][1];

describe("sendOrderConfirmation", () => {
  beforeEach(() => mockCreate.mockClear());

  it("includes the Zelle recipient and amount for Zelle orders", async () => {
    await sendOrderConfirmation(order("ZELLE"), {
      zelleRecipient: "pay@example.com",
      orderTotal: "15.00",
    });

    const { text, html } = sentMessage();
    expect(text).toContain("Send $15.00 via Zelle to: pay@example.com");
    expect(text).toContain("not verified automatically");
    expect(html).toContain("<strong>pay@example.com</strong>");
    expect(html).toContain("<strong>$15.00</strong>");
  });

  it("escapes the Zelle recipient in the HTML", async () => {
    await sendOrderConfirmation(order("ZELLE"), {
      zelleRecipient: "<b>x</b>",
      orderTotal: "1.00",
    });

    expect(sentMessage().html).not.toContain("<b>x</b>");
  });

  it("leaves out Zelle details for other payment methods", async () => {
    await sendOrderConfirmation(order("VENMO"), {
      zelleRecipient: "pay@example.com",
      orderTotal: "15.00",
    });

    const { text, html } = sentMessage();
    expect(text).not.toContain("Zelle");
    expect(html).not.toContain("pay@example.com");
  });
});
