"use client";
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
	FormField,
	FormItem,
	FormLabel,
	FormControl,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import UploadImageComponent from "@/components/custom/UploadImageComponent";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateFundraiserBody } from "common/schemas/fundraiser";
import { useForm } from "react-hook-form";
import { z } from "zod";

const VenmoFormSchema = CreateFundraiserBody.pick({
	venmoUsername: true,
	venmoEmail: true,
	zelleRecipient: true,
	zelleQrUrl: true,
})
	.refine((data) => !data.zelleQrUrl || !!data.zelleRecipient, {
		message:
			"Add the phone number or email the QR code sends to, so buyers can also type it in",
		path: ["zelleRecipient"],
	})
	.refine(
	(data) => {
		const hasVenmo = data.venmoUsername || data.venmoEmail;
		const hasBoth = data.venmoUsername && data.venmoEmail;
		return !hasVenmo || hasBoth;
	},
	{
		message:
			"Both Venmo username and email must be provided together, or both must be empty",
		path: ["venmoUsername", "venmoEmail"],
	}
);

export function FundraiserVenmoInfoForm({
	defaultValues,
	onNext,
	onBack,
	onSave,
	isSubmitting,
}: {
	defaultValues: z.infer<typeof VenmoFormSchema>;
	onNext: (data: z.infer<typeof VenmoFormSchema>) => void;
	onBack: (data?: z.infer<typeof VenmoFormSchema>) => void;
	onSave: (data: z.infer<typeof VenmoFormSchema>) => void;
	isSubmitting: boolean;
}) {
	const form = useForm<z.infer<typeof VenmoFormSchema>>({
		resolver: zodResolver(VenmoFormSchema),
		defaultValues: {
			venmoUsername: defaultValues.venmoUsername,
			venmoEmail: defaultValues.venmoEmail,
			zelleRecipient: defaultValues.zelleRecipient ?? "",
			zelleQrUrl: defaultValues.zelleQrUrl ?? "",
		},
	});
	return (
		<Card>
			<CardHeader>
				<CardTitle>Payment Information</CardTitle>
				<CardDescription>
					Add the Venmo email and username of the organizer who the buyers will
					be paying to. You can also accept Zelle.
				</CardDescription>
			</CardHeader>

			<Form {...form}>
				<form
					autoComplete="off"
					onSubmit={form.handleSubmit((data) => {
						onNext(data);
					})}>
					<CardContent className="space-y-2">
						<FormField
							control={form.control}
							name="venmoUsername"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Venmo Username</FormLabel>
									<FormControl>
										<Input
											placeholder="Venmo Username"
											{...field}
											value={field.value ?? ""}
											onChange={(e) => {
												const value = e.target.value || "";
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
							name="venmoEmail"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Venmo Email</FormLabel>
									<FormControl>
										<Input
											placeholder="Venmo Email"
											{...field}
											value={field.value ?? ""}
											onChange={(e) => {
												const value = e.target.value || "";
												field.onChange(value);
											}}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<div className="pt-4 mt-2 border-t space-y-2">
							<h3 className="text-sm font-semibold">Zelle (optional)</h3>
							<p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
								Zelle payments are not verified automatically, unlike Venmo. You
								will need to confirm them manually from the order page.
							</p>
							<FormField
								control={form.control}
								name="zelleRecipient"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Zelle Phone or Email</FormLabel>
										<FormControl>
											<Input
												placeholder="Phone number or email registered with Zelle"
												{...field}
												value={field.value ?? ""}
												onChange={(e) => field.onChange(e.target.value)}
											/>
										</FormControl>
										<p className="text-xs text-muted-foreground">
											An email or a 10-digit US phone number. Leave blank to
											not offer Zelle at checkout.
										</p>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="zelleQrUrl"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Zelle QR Code (optional)</FormLabel>
										<p className="text-xs text-muted-foreground">
											Upload the QR code from your bank app&apos;s Zelle screen.
											Buyers see it with their order, and you can show it full
											screen while tabling.
										</p>
										<FormControl>
											<UploadImageComponent
												imageUrls={field.value ? [field.value] : []}
												setImageUrls={(urls) => field.onChange(urls[0] ?? "")}
												folder="zelle-qr"
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
						</div>
					</CardContent>
					<CardFooter className="flex justify-between">
						<Button
							type="button"
							variant="outline"
							onClick={form.handleSubmit(onBack, () => onBack())}
						>
							Back
						</Button>
						<div className="flex gap-2">
							<Button
								type="button"
								onClick={form.handleSubmit(onSave)}
								className="text-[#333F37] border border-current bg-transparent hover:bg-[#e6f0ea]"
								disabled={isSubmitting}
							>
								{isSubmitting ? "Processing..." : "Save"}
							</Button>
							<Button type="submit">Next</Button>
						</div>
					</CardFooter>
				</form>
			</Form>
		</Card>
	);
}
