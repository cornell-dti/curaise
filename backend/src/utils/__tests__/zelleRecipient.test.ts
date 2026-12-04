import {
  UpdateFundraiserBody,
  ZelleRecipientInput,
  zelleRecipientCopyText,
} from "common";

describe("ZelleRecipientInput", () => {
  it.each([
    ["(607) 555-0142", "(607) 555-0142"],
    ["607-555-0142", "(607) 555-0142"],
    ["607.555.0142", "(607) 555-0142"],
    ["6075550142", "(607) 555-0142"],
    ["+1 607 555 0142", "(607) 555-0142"],
    ["16075550142", "(607) 555-0142"],
    ["  pay@example.com ", "pay@example.com"],
  ])("accepts %j as %j", (input, expected) => {
    expect(ZelleRecipientInput.parse(input)).toBe(expected);
  });

  it.each([
    "555-0142", // 7 digits
    "607555014", // 9 digits
    "60755501421", // 11 digits not starting with 1
    "+44 20 7946 0958", // not a US number
    "607-555-0142 ext 2",
    "pay@",
    "venmo-handle",
  ])("rejects %j", (input) => {
    expect(ZelleRecipientInput.safeParse(input).success).toBe(false);
  });

  it.each(["", "   ", null, undefined])("treats %j as no Zelle", (input) => {
    expect(ZelleRecipientInput.parse(input)).toBeUndefined();
  });

  it("rejects a bad recipient in the update body", () => {
    const result = UpdateFundraiserBody.safeParse({
      name: "Sale",
      description: "",
      imageUrls: [],
      buyingStartsAt: new Date(),
      buyingEndsAt: new Date(),
      zelleRecipient: "555-0142",
    });
    expect(result.success).toBe(false);
  });
});

describe("zelleRecipientCopyText", () => {
  it("copies bare digits for a phone number", () => {
    expect(zelleRecipientCopyText("(607) 555-0142")).toBe("6075550142");
  });

  it("copies an email as is", () => {
    expect(zelleRecipientCopyText("pay@example.com")).toBe("pay@example.com");
  });
});
