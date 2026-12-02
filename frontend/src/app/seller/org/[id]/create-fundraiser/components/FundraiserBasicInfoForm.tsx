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
import UploadImageComponent from "@/components/custom/UploadImageComponent";
import { InfoTooltip } from "@/components/custom/MoreInfoToolTip";

const BasicInformationSchema = CreateFundraiserBody.pick({
  name: true,
  description: true,
  imageUrls: true,
  goalAmount: true,
  expenses: true,
});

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
    defaultValues: {
      name: defaultValues.name,
      description: defaultValues.description,
      imageUrls: defaultValues.imageUrls,
      goalAmount: defaultValues.goalAmount,
    },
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
                    <InfoTooltip content="Costs not already counted in an item's cost per unit, such as booth fees or supplies. Never shown to buyers. If you leave both blank, analytics shows revenue only." />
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

          </CardContent>
          <CardFooter className="flex justify-end gap-2">
            <Button
              type="button"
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
