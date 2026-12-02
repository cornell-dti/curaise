import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LocalDate } from "@/components/ui/LocalDate";
import { CreateFundraiserBody, CreateFundraiserItemBody } from "common";
import { z } from "zod";
import Image from "next/image";
import { itemCategoryInfo } from "@/lib/item-categories";

export function ReviewFundraiserForm({
  formData,
  items,
  onSave,
  onBack,
  isSubmitting,
}: {
  formData: z.infer<typeof CreateFundraiserBody>;
  items: z.infer<typeof CreateFundraiserItemBody>[];
  onSave: () => void;
  onBack: () => void;
  isSubmitting: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Review Fundraiser</CardTitle>
        <CardDescription>
          Review the information about your fundraiser before creating it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <h3 className="text-lg font-medium">Fundraiser Details</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-lg">
            <div>
              <p className="text-sm font-medium text-gray-500">Name</p>
              <p>{formData.name}</p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Goal Amount</p>
              <p>
                {formData.goalAmount
                  ? `${
                      typeof formData.goalAmount === "object" &&
                      "toFixed" in formData.goalAmount
                        ? formData.goalAmount.toFixed(2)
                        : parseFloat(String(formData.goalAmount)).toFixed(2)
                    }`
                  : "No goal set"}
              </p>
            </div>
            <div className="md:col-span-2">
              <p className="text-sm font-medium text-gray-500">Description</p>
              <p
                className={`whitespace-pre-wrap ${
                  !formData.description ? "text-muted-foreground" : ""
                }`}
              >
                {formData.description || "Not provided"}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-medium">Payment Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-lg">
            <div>
              <p className="text-sm font-medium text-gray-500">
                Venmo Username
              </p>
              <p
                className={
                  !formData.venmoUsername ? "text-muted-foreground" : ""
                }
              >
                {formData.venmoUsername || "Not provided"}
              </p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Venmo Email</p>
              <p
                className={!formData.venmoEmail ? "text-muted-foreground" : ""}
              >
                {formData.venmoEmail || "Not provided"}
              </p>
            </div>
            <div className="md:col-span-2">
              <p className="text-sm font-medium text-gray-500">
                Zelle Phone or Email
              </p>
              <p
                className={
                  !formData.zelleRecipient ? "text-muted-foreground" : ""
                }
              >
                {formData.zelleRecipient || "Not provided (Zelle not offered)"}
              </p>
              {formData.zelleQrUrl && (
                <Image
                  src={formData.zelleQrUrl}
                  alt="Zelle QR code"
                  width={128}
                  height={128}
                  className="mt-2 h-32 w-32 rounded border object-contain"
                />
              )}
              {formData.zelleRecipient && (
                <p className="mt-1 text-xs text-amber-800">
                  Zelle payments are not verified automatically, unlike Venmo.
                  You will need to confirm them manually from the order page.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-medium">Timeline</h3>
          <div className="grid grid-cols-1 gap-4 p-4 border rounded-lg">
            <div>
              <p className="text-sm font-medium text-gray-500">Buying Period</p>
              <p>
                <LocalDate date={formData.buyingStartsAt} formatStr="MMM d, yyyy h:mm a" /> -{" "}
                <LocalDate date={formData.buyingEndsAt} formatStr="MMM d, yyyy h:mm a" />
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-medium">Pickup Events</h3>
          <div className="space-y-2">
            {formData.pickupEvents.map((event, index) => (
              <div key={index} className="p-4 border rounded-lg">
                <div className="space-y-2">
                  <div>
                    <p className="text-sm font-medium text-gray-500">
                      Location
                    </p>
                    <p>{event.location}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">
                      Time Window
                    </p>
                    <p>
                      <LocalDate date={event.startsAt} formatStr="MMM d, yyyy h:mm a" /> -{" "}
                      <LocalDate date={event.endsAt} formatStr="MMM d, yyyy h:mm a" />
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {items.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-lg font-medium">Items ({items.length})</h3>
            <p className="text-sm text-gray-500">
              You can edit these items after the fundraiser is created.
            </p>
            <div className="space-y-2">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="p-4 border rounded-lg flex justify-between items-start"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{item.name}</p>
                      <span className="text-gray-400">·</span>
                      <span className="text-sm text-gray-500">
                        {itemCategoryInfo[item.category].label}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">{item.description}</p>
                  </div>
                  <p className="font-medium">
                    $
                    {typeof item.price === "object" && "toFixed" in item.price
                      ? item.price.toFixed(2)
                      : parseFloat(String(item.price)).toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-sm text-yellow-800">
            <strong>Note:</strong> Once created, you can edit fundraiser info
            and these items, add more items, and send announcements to buyers.
          </p>
        </div>
      </CardContent>
      <CardFooter className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button 
          type="submit" 
          onClick={onSave}
          disabled={isSubmitting}
        >
          {isSubmitting ? "Processing..." : "Save Fundraiser"}
        </Button>
      </CardFooter>
    </Card>
  );
}
