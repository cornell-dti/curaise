import Image from "next/image";
import { TriangleAlert } from "lucide-react";
import { zelleRecipientCopyText } from "common";
import { CopyButton } from "@/components/custom/CopyButton";

export const ZELLE_NOT_VERIFIED_NOTE =
  "Zelle payments are not verified automatically, unlike Venmo. The seller will confirm your payment manually.";

/**
 * Where and how much a buyer should send for a Zelle order.
 */
export function ZellePaymentDetails({
  recipient,
  amount,
  qrUrl,
}: {
  recipient: string;
  amount: string;
  qrUrl?: string | null;
}) {
  return (
    <div className="space-y-3 text-left">
      {qrUrl && (
        <div className="flex flex-col items-center gap-1">
          <Image
            src={qrUrl}
            alt="Zelle QR code"
            width={176}
            height={176}
            className="h-44 w-44 rounded-md border bg-white object-contain p-1"
          />
          <p className="text-xs text-muted-foreground">
            Scan with your bank app to pay with Zelle
          </p>
        </div>
      )}

      <div className="space-y-1">
        <p className="text-sm">Send via Zelle to:</p>
        <div className="flex items-center gap-2">
          <code className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded text-sm font-mono break-all">
            {recipient}
          </code>
          <CopyButton text={zelleRecipientCopyText(recipient)} />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-sm">Amount to send:</p>
        <div className="flex items-center gap-2">
          <code className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded text-sm font-mono">
            ${amount}
          </code>
          <CopyButton text={amount} />
        </div>
      </div>

      <p className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{ZELLE_NOT_VERIFIED_NOTE}</span>
      </p>
    </div>
  );
}

/**
 * Big Zelle QR and recipient for a seller to hold up to buyers in person.
 */
export function ZelleTablingDisplay({
  fundraiserName,
  recipient,
  qrUrl,
  amount,
}: {
  fundraiserName: string;
  recipient: string;
  qrUrl?: string | null;
  amount?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#6d1ed4] text-lg font-bold text-white">
          Z
        </span>
        <span className="text-2xl font-semibold">Pay with Zelle</span>
      </div>
      <p className="text-muted-foreground">{fundraiserName}</p>
      {qrUrl ? (
        <Image
          src={qrUrl}
          alt="Zelle QR code"
          width={360}
          height={360}
          className="h-[min(60vh,360px)] w-[min(60vh,360px)] rounded-lg border bg-white object-contain p-2"
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          No QR code uploaded. Buyers can send to the recipient below.
        </p>
      )}
      <div>
        <p className="text-sm text-muted-foreground">Send to</p>
        <p className="text-3xl font-bold break-all">{recipient}</p>
      </div>
      {amount && (
        <div>
          <p className="text-sm text-muted-foreground">Amount</p>
          <p className="text-3xl font-bold">${amount}</p>
        </div>
      )}
    </div>
  );
}
