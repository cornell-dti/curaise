import { z } from "zod";

// Zelle sends to either an email or a US mobile number.

/**
 * The 10 digits of a US phone number, or null when the text is not one.
 * Accepts common formatting: "(607) 555-0142", "607.555.0142", "+1 607 555 0142".
 */
export const parseUsPhoneDigits = (value: string): string | null => {
  if (!/^[\d\s().+-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith("1")) return digits.slice(1);
  return null;
};

const formatUsPhone = (digits: string) =>
  `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;

/**
 * What a buyer should paste into Zelle: the bare 10 digits for a phone
 * number, the address itself for an email.
 */
export const zelleRecipientCopyText = (recipient: string) =>
  parseUsPhoneDigits(recipient) ?? recipient;

export const ZELLE_RECIPIENT_ERROR =
  "Enter an email or a 10-digit US phone number";

/**
 * A Zelle recipient as typed by a seller. Empty means Zelle is not offered.
 * Phone numbers are stored as "(607) 555-0142"; emails are stored trimmed.
 */
export const ZelleRecipientInput = z
  .string()
  .nullish()
  .transform((value, ctx) => {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;

    if (trimmed.includes("@")) {
      if (!z.string().email().max(255).safeParse(trimmed).success) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: ZELLE_RECIPIENT_ERROR });
        return z.NEVER;
      }
      return trimmed;
    }

    const digits = parseUsPhoneDigits(trimmed);
    if (!digits) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: ZELLE_RECIPIENT_ERROR });
      return z.NEVER;
    }
    return formatUsPhone(digits);
  });

/** An uploaded Zelle QR code image URL. Empty means none. */
export const ZelleQrUrlInput = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || undefined)
  .pipe(z.string().url().optional());
