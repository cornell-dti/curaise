"use client";

import { useState } from "react";
import { z } from "zod";
import { CompleteItemSchema, NetIdSchema, normalizeNetId } from "common";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { FundraiserItemCard } from "@/app/buyer/fundraiser/[id]/components/FundraiserItemCard";
import { mutationFetch } from "@/lib/fetcher";
import { useItemsAvailability } from "@/hooks/useItemsAvailability";
import { PaymentMethodIcon } from "@/components/custom/PaymentMethodIcon";
import { ZelleTablingDisplay } from "@/components/custom/ZellePaymentDetails";
import { cn } from "@/lib/utils";
import {
  formatCapacityIssueMessage,
  getCapacityIssues,
} from "@/lib/capacity";

type Item = z.infer<typeof CompleteItemSchema>;

interface ManualOrderModalProps {
  fundraiserId: string;
  fundraiserName: string;
  zelleRecipient?: string | null;
  zelleQrUrl?: string | null;
  items: Item[];
  token: string;
  onOrderCreated: () => void;
  isPast: boolean;
}

interface ItemQuantity {
  [itemId: string]: number;
}

export function ManualOrderModal({
  fundraiserId,
  fundraiserName,
  zelleRecipient,
  zelleQrUrl,
  items,
  token,
  onOrderCreated,
  isPast,
}: ManualOrderModalProps) {
  const [open, setOpen] = useState(false);
  const [quantities, setQuantities] = useState<ItemQuantity>({});
  const [buyerName, setBuyerName] = useState("");
  const [buyerNetId, setBuyerNetId] = useState("");
  // How the buyer at the table is paying. Zelle needs a recipient to show.
  const [paymentMethod, setPaymentMethod] = useState<"OTHER" | "ZELLE">(
    "OTHER",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const {
    items: availabilityItems,
    isLoading: isAvailabilityLoading,
    mutate: refreshAvailability,
  } = useItemsAvailability(fundraiserId);

  // Updates the quantity for a specific item
  // delta is how many quantities are beign changes (e.g +1, -1)
  // Going over an item's stock limit is allowed here (the seller may have
  // extra stock on hand); it is surfaced as a warning above the save button.
  const handleQuantityChange = (itemId: string, delta: number) => {
    setQuantities((prev) => {
      const currentQty = prev[itemId] || 0;

      // Calculates new quantity, max to ensure nonnegative
      const newQty = Math.max(0, currentQty + delta);

      if (newQty === 0) {
        // This is a destructing syntax that discards the item
        // Remains the rest of the items with nonzero quantities
        const { [itemId]: _, ...rest } = prev;
        return rest;
      }

      return { ...prev, [itemId]: newQty };
    });
  };

  const calculateTotal = () => {
    return Object.entries(quantities).reduce((total, [itemId, qty]) => {
      const item = items.find((i) => i.id === itemId);
      if (!item) return total;
      return total + Number(item.price) * qty;
    }, 0);
  };

  const requestedItems = Object.entries(quantities).flatMap(([itemId, quantity]) => {
    const item = items.find((candidate) => candidate.id === itemId);
    if (!item) {
      return [];
    }

    return {
      itemId,
      itemName: item.name,
      quantity,
    };
  });
  const capacityIssues = availabilityItems
    ? getCapacityIssues(requestedItems, availabilityItems)
    : [];
  // Items taken off sale block the order; going over a stock limit only warns
  const blockingIssues = capacityIssues.filter(
    (issue) => issue.reason === "ITEM_UNAVAILABLE",
  );
  const overLimitIssues = capacityIssues.filter(
    (issue) => issue.reason === "CAPACITY_EXCEEDED",
  );
  const hasBlockingIssues = blockingIssues.length > 0;
  const isAvailabilityPending = isAvailabilityLoading || !availabilityItems;
  const normalizedNetId = normalizeNetId(buyerNetId);
  const isNetIdInvalid =
    normalizedNetId.length > 0 &&
    !NetIdSchema.safeParse(normalizedNetId).success;
  const hasBuyer = buyerName.trim().length > 0 && normalizedNetId.length > 0;

  const resetForm = () => {
    setQuantities({});
    setBuyerName("");
    setBuyerNetId("");
    setPaymentMethod("OTHER");
  };

  const handleSaveOrder = async () => {
    // Check that at least one item is selected to place the manual order
    if (Object.keys(quantities).length === 0) {
      toast.error("Please select at least one item");
      return;
    }

    if (!hasBuyer || isNetIdInvalid) {
      toast.error("Please enter the buyer's name and a valid NetID");
      return;
    }

    setIsSubmitting(true);

    try {
      const latestItems = (await refreshAvailability()) ?? availabilityItems;
      if (!latestItems) {
        toast.error("Unable to verify item availability. Please try again.");
        return;
      }

      const latestBlockingIssue = getCapacityIssues(
        requestedItems,
        latestItems,
      ).find((issue) => issue.reason === "ITEM_UNAVAILABLE");
      if (latestBlockingIssue) {
        toast.error(formatCapacityIssueMessage(latestBlockingIssue));
        return;
      }

      const orderItems = Object.entries(quantities).map(
        ([itemId, quantity]) => ({
          itemId,
          quantity,
        }),
      );

      await mutationFetch("/order/create", {
        token,
        body: {
          fundraiserId,
          items: orderItems,
          payment_method: paymentMethod,
          markAsPickedUp: true,
          buyerName: buyerName.trim(),
          buyerNetId: normalizedNetId,
        },
      });

      toast.success("Manual order created successfully");
      setOpen(false);
      resetForm(); // Refresh all local states of buyer and item quantities
      onOrderCreated(); // Will refresh the page
    } catch (error) {
      console.error("Error creating order:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to create order",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const total = calculateTotal();
  const hasItems = Object.keys(quantities).length > 0;

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    // Clear buyer and quantities when closing the modal
    if (!newOpen) {
      resetForm();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button className="bg-black hover:bg-gray-800 text-white">
          Add order
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto pt-8">
        <DialogHeader className="mb-3">
          <DialogTitle className="text-3xl font-bold">
            Manually add an order
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div>
            <h3 className="text-2xl font-semibold mb-4">Buyer</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="manual-order-buyer-name">Name</Label>
                <Input
                  id="manual-order-buyer-name"
                  placeholder="Jane Doe"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  maxLength={255}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="manual-order-buyer-netid">NetID</Label>
                <Input
                  id="manual-order-buyer-netid"
                  placeholder="abc123"
                  value={buyerNetId}
                  onChange={(e) => setBuyerNetId(e.target.value)}
                  aria-invalid={isNetIdInvalid}
                />
                {isNetIdInvalid && (
                  <p className="text-sm text-[#9f1239]">
                    Enter a NetID like abc123
                  </p>
                )}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-2xl font-semibold mb-4">Items</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((item) => {
                const quantity = quantities[item.id] || 0;
                const availabilityItem = availabilityItems?.find(
                  (candidate) => candidate.id === item.id,
                );
                // Sold-out items stay orderable here; only off-sale ones lock
                const isUnavailable =
                  !availabilityItem || availabilityItem.offsale;

                return (
                  <FundraiserItemCard
                    key={item.id}
                    item={item}
                    amount={quantity}
                    increment={() => handleQuantityChange(item.id, 1)}
                    decrement={() => handleQuantityChange(item.id, -1)}
                    isOutOfStock={isUnavailable}
                    disableIncrement={isUnavailable}
                    isPast={isPast}
                  />
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-2xl font-semibold mb-4">Payment</h3>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["OTHER", "Cash"],
                  ["ZELLE", "Zelle"],
                ] as const
              )
                .filter(([method]) => method !== "ZELLE" || !!zelleRecipient)
                .map(([method, label]) => (
                  <Button
                    key={method}
                    type="button"
                    variant="outline"
                    aria-pressed={paymentMethod === method}
                    onClick={() => setPaymentMethod(method)}
                    className={cn(
                      "gap-2",
                      paymentMethod === method &&
                        "border-black ring-1 ring-black",
                    )}
                  >
                    <PaymentMethodIcon method={method} />
                    {label}
                  </Button>
                ))}
            </div>
            {!zelleRecipient && (
              <p className="mt-2 text-sm text-[#5f5f5f]">
                Add a Zelle phone or email in Edit &gt; Payment Information to
                take Zelle here.
              </p>
            )}
            {paymentMethod === "ZELLE" && zelleRecipient && (
              <div className="mt-4 rounded-lg border p-6">
                <ZelleTablingDisplay
                  fundraiserName={fundraiserName}
                  recipient={zelleRecipient}
                  qrUrl={zelleQrUrl}
                  amount={hasItems ? total.toFixed(2) : undefined}
                />
                <p className="mt-4 text-center text-sm text-[#5f5f5f]">
                  Show this to the buyer. Zelle isn&apos;t verified
                  automatically, so check your bank app before saving.
                </p>
              </div>
            )}
          </div>

          <div className="border-t pt-4">
            <div className="flex justify-between items-center text-xl font-bold mb-4">
              <span>Total</span>
              <span>${total.toFixed(2)}</span>
            </div>

            {isAvailabilityPending && hasItems && (
              <p className="text-sm text-[#5f5f5f] mb-3">
                Checking live item availability...
              </p>
            )}
            {hasBlockingIssues && (
              <div className="rounded-[8px] border border-[#f5c2c7] bg-[#fdf2f2] px-3 py-2 mb-3">
                <p className="text-sm font-semibold text-[#9f1239]">
                  You can&apos;t place this order right now:
                </p>
                <div className="mt-1 space-y-1">
                  {blockingIssues.map((issue) => (
                    <p
                      key={`${issue.itemId}-${issue.reason}`}
                      className="text-sm text-[#9f1239]"
                    >
                      • {formatCapacityIssueMessage(issue)}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {overLimitIssues.length > 0 && (
              <div
                role="alert"
                className="rounded-[8px] border border-yellow-300 bg-yellow-50 px-3 py-2 mb-3"
              >
                <p className="text-sm font-semibold text-yellow-800">
                  This order goes over the stock limit. Only save it if you
                  have extra stock on hand.
                </p>
                <div className="mt-1 space-y-1">
                  {overLimitIssues.map((issue) => (
                    <p key={issue.itemId} className="text-sm text-yellow-800">
                      • {issue.itemName}: {issue.requested} in this order,{" "}
                      {issue.available} left in stock
                    </p>
                  ))}
                </div>
              </div>
            )}

            <p className="text-sm text-[#5f5f5f] mb-3">
              This manual order will be automatically marked as picked up when
              placed.
            </p>

            <Button
              onClick={handleSaveOrder}
              disabled={
                !hasItems ||
                !hasBuyer ||
                isNetIdInvalid ||
                isSubmitting ||
                isAvailabilityPending ||
                hasBlockingIssues
              }
              className="w-full bg-black hover:bg-gray-800 text-white h-12 text-base"
            >
              {isSubmitting ? "Saving..." : "Save order"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
