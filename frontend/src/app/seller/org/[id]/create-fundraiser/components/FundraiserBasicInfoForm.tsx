import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateFundraiserBody } from "common";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { DateTimePicker } from "@/components/custom/DateTimePicker";
import { ControllerRenderProps } from "react-hook-form";
import UploadImageComponent from "@/components/custom/UploadImageComponent";
import { InfoTooltip } from "@/components/custom/MoreInfoToolTip";

const BasicInformationSchema = CreateFundraiserBody.omit({
  organizationId: true,
  pickupEvents: true,
}).refine(
  (data) => {
    // Check if buying end date is after buying start date
    if (data.buyingStartsAt && data.buyingEndsAt) {
      return new Date(data.buyingEndsAt) > new Date(data.buyingStartsAt);
    }
    return true;
  },
  {
    message: "Buying end date must be after buying start date",
    path: ["buyingEndsAt"],
  },
);

// Adapter component that connects react-hook-form field to DateTimePicker
const DateTimeFieldAdapter = ({
  field,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  field: ControllerRenderProps<any, any>;
}) => {
  return <DateTimePicker value={field.value} onChange={field.onChange} />;
};

export function FundraiserBasicInfoForm({
  defaultValues,
  onNext,
  onSave,
  isSubmitting,
}: {
  defaultValues: z.infer<typeof BasicInformationSchema>;
  onNext: (data: z.infer<typeof BasicInformationSchema>) => void;
  onSave: (data: z.infer<typeof BasicInformationSchema>) => void;
  isSubmitting: boolean;
}) {
  const form = useForm<z.infer<typeof BasicInformationSchema>>({
    resolver: zodResolver(BasicInformationSchema),
    defaultValues: defaultValues,
  });

  return (
    <Card>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((data) => {
            onNext(data);
          })}
        >
          <CardHeader>
            <CardTitle>Fundraiser Information</CardTitle>
            <CardDescription>
              Provide the basic information about your fundraiser.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input placeholder="Fundraiser Name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describe your fundraiser..."
                      {...field}
                      className="min-h-24"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="imageUrls"
              render={() => (
                <FormItem>
                  <FormLabel>Images (Optional)</FormLabel>
                  <UploadImageComponent
                    imageUrls={form.getValues("imageUrls")}
                    setImageUrls={(imageUrls: string[]) => {
                      form.setValue("imageUrls", imageUrls);
                    }}
                    folder="fundraisers"
                    allowMultiple
                  />
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="goalAmount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    Goal Amount (Optional){" "}
                    <InfoTooltip content="The profit you want to raise, after costs. Profit is calculated from the expenses and item costs you enter." />
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="0.00"
                      value={field.value?.toString() || ""}
                      onChange={(e) => {
                        const value = e.target.value
                          ? parseFloat(e.target.value)
                          : undefined;
                        field.onChange(value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="expenses"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    Expenses (Optional){" "}
                    <InfoTooltip content="Total costs for this fundraiser, such as ingredients, supplies, or booth fees. Never shown to buyers. You can enter a cost per item instead. If you leave both blank, analytics shows revenue only." />
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      placeholder="0.00"
                      value={field.value != null ? field.value.toString() : ""}
                      onChange={(e) => {
                        // Treat unparseable input (NaN) as blank so it is never saved as a cost
                        const parsed = parseFloat(e.target.value);
                        field.onChange(Number.isNaN(parsed) ? null : parsed);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              <p className="mb-2 font-medium flex items-center">
                Buying Period{" "}
                <InfoTooltip content="This is the time period you want customers to be able to order an item for this fundraiser. After this time period is past, users will NOT be able to order from this fundraiser." />
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="buyingStartsAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start Date</FormLabel>
                      <FormControl>
                        <DateTimeFieldAdapter field={field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="buyingEndsAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>End Date</FormLabel>
                      <FormControl>
                        <DateTimeFieldAdapter field={field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-end gap-2">
            <Button
              onClick={form.handleSubmit(onSave)}
              className="text-[#333F37] border border-current bg-transparent hover:bg-[#e6f0ea]"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Processing..." : "Save"}
            </Button>
            <Button type="submit">Next</Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
