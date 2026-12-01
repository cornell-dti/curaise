import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import UploadImageComponent from "@/components/custom/UploadImageComponent";
import { InfoTooltip } from "@/components/custom/MoreInfoToolTip";
import { UseFormReturn } from "react-hook-form";
import { CreateFundraiserItemBody, SellerItem } from "common";
import { z } from "zod";
import { toast } from "sonner";
import { DEFAULT_ITEM_VALUES } from "./EditItems";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { SetStateAction } from "react";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { itemCategories } from "@/lib/item-categories";
import { Decimal } from "decimal.js";
import { mutationFetch } from "@/lib/fetcher";
import { useRouter } from "next/navigation";

// Type for tracking pending new items
export type PendingItemChanges = {
	created: { tempId: string; data: z.infer<typeof CreateFundraiserItemBody> }[];
};

// Callback to add a new pending item
export type OnAddPendingItem = (
	tempId: string,
	item: z.infer<typeof CreateFundraiserItemBody>
) => void;

// Callback to update a pending item by temp ID
export type OnUpdatePendingItem = (
	tempId: string,
	item: z.infer<typeof CreateFundraiserItemBody>
) => void;

type ItemDialogSharedProps = {
	open: boolean;
	setOpen: React.Dispatch<SetStateAction<boolean>>;
	form: UseFormReturn<z.infer<typeof CreateFundraiserItemBody>>;
	mode: "add" | "edit";
};

type LocalItemDialogProps = ItemDialogSharedProps & {
	persistence: "local";
	onLocalSubmit: (item: z.infer<typeof CreateFundraiserItemBody>) => void;
};

type FundraiserItemDialogProps = ItemDialogSharedProps & {
	persistence?: "fundraiser";
	token: string;
	fundraiserId: string;
	items: SellerItem[];
	setItems: React.Dispatch<SetStateAction<SellerItem[]>>;
	editingIndex: number | null;
	isPublished?: boolean;
	onAddPendingItem?: OnAddPendingItem;
	onUpdatePendingItem?: OnUpdatePendingItem;
};

export function ItemDialog(
	props: LocalItemDialogProps | FundraiserItemDialogProps
) {
	const { open, setOpen, form, mode } = props;
	const router = useRouter();
	const getPublishedLimitValidationError = (
		existingLimit: number | null,
		nextLimit: number | undefined
	) => {
		if (existingLimit === null) {
			if (nextLimit !== undefined) {
				return "Cannot add an inventory cap to a published item.";
			}
			return null;
		}

		if (nextLimit === undefined) {
			return "Cannot remove an inventory cap from a published item.";
		}

		if (nextLimit < existingLimit) {
			return `Cannot decrease inventory cap. Current cap is ${existingLimit}.`;
		}

		return null;
	};

	const handleSubmitItem = async (
		data: z.infer<typeof CreateFundraiserItemBody>
	) => {
		const item: z.infer<typeof CreateFundraiserItemBody> = {
			...data,
			offsale: false,
		};

		// Creation wizard keeps items in parent state until the fundraiser exists.
		if (props.persistence === "local") {
			props.onLocalSubmit(item);
			setOpen(false);
			form.reset(DEFAULT_ITEM_VALUES);
			return;
		}

		const {
			token,
			fundraiserId,
			items,
			setItems,
			editingIndex,
			isPublished,
			onAddPendingItem,
			onUpdatePendingItem,
		} = props;

		// Always store changes locally
		if (mode === "add" || editingIndex === null) {
			// Create a temporary item for display
			const tempId = `temp-${Date.now()}`;
			const tempItem: SellerItem = {
				id: tempId,
				name: item.name,
				description: item.description,
				price: new Decimal(item.price),
				imageUrl: item.imageUrl,
				offsale: false,
				limit: item.limit ?? null,
				unitCost: item.unitCost == null ? null : new Decimal(item.unitCost),
				category: item.category,
			};
			setItems((prev) => [...prev, tempItem]);

			// Track this pending item with its temp ID
			if (onAddPendingItem) {
				onAddPendingItem(tempId, item);
			}
			toast.success("Item added (will be saved when you finalize)");
		} else {
			// Edit existing item locally
			const editingItem = items[editingIndex];
			if (!editingItem) {
				toast.error("Could not find item to update");
				return;
			}

			const isPublishedExistingItem =
				!!isPublished && !editingItem.id.startsWith("temp-");
			if (isPublishedExistingItem) {
				const limitError = getPublishedLimitValidationError(
					editingItem.limit ?? null,
					item.limit
				);
				if (limitError) {
					toast.error(limitError);
					return;
				}
			}

			// If editing a real (non-temp) item on a published fundraiser, call the API directly
			if (isPublishedExistingItem) {
				try {
					await mutationFetch(
						`/fundraiser/${fundraiserId}/items/${editingItem.id}/update`,
						{
							token,
							body: {
								name: item.name,
								description: item.description,
								price: item.price,
								imageUrl: item.imageUrl,
								offsale: editingItem.offsale,
								limit: item.limit !== undefined ? item.limit : null,
								// Cost is seller-only, so it stays editable after publishing
								unitCost: item.unitCost ?? null,
								category: item.category,
							},
						}
					);
					router.refresh();
				} catch (error) {
					toast.error(
						`Failed to update item: ${error instanceof Error ? error.message : "Unknown error"}`
					);
					return;
				}
			}

			// Update item in local state
			const updatedItem: SellerItem = {
				...editingItem,
				name: item.name,
				description: item.description,
				price: new Decimal(item.price),
				imageUrl: item.imageUrl,
				limit: item.limit !== undefined ? item.limit : null,
				unitCost: item.unitCost == null ? null : new Decimal(item.unitCost),
				category: item.category,
			};
			setItems((prev) =>
				prev.map((it, idx) => (idx === editingIndex ? updatedItem : it))
			);

			// If editing a temp item, update the pending changes
			if (editingItem.id.startsWith("temp-") && onUpdatePendingItem) {
				onUpdatePendingItem(editingItem.id, item);
			}

			toast.success(
				isPublished && !editingItem.id.startsWith("temp-")
					? "Item updated successfully"
					: "Item updated (will be saved when you finalize)"
			);
		}

		setOpen(false);
		form.reset(DEFAULT_ITEM_VALUES);
	};

	const currentItem =
		props.persistence === "local" || props.editingIndex === null
			? null
			: props.items[props.editingIndex];
	const isPublished = props.persistence === "local" ? false : props.isPublished;
	const isRealPublishedItem =
		isPublished && currentItem && !currentItem.id.startsWith("temp-");
	// For published items with no existing limit, the limit field is locked
	const limitLocked = isRealPublishedItem && currentItem.limit == null;
	// For published items with an existing limit, can only increase
	const limitIncreaseOnly = isRealPublishedItem && currentItem.limit != null;

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent className="flex max-h-[90vh] max-w-2xl flex-col">
				<Form {...form}>
					<form
						onSubmit={form.handleSubmit(handleSubmitItem)}
						className="flex min-h-0 flex-1 flex-col">
						<DialogHeader className="shrink-0">
							<DialogTitle>
								{mode === "add"
									? "Add Fundraiser Item"
									: "Edit Fundraiser Item"}
							</DialogTitle>
						</DialogHeader>
						{/* -mx-1 px-1 keeps input focus rings from being clipped by the scroll container */}
						<div className="-mx-1 grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain px-1 pt-4">
							<FormField
								control={form.control}
								name="name"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Item Name</FormLabel>
										<FormControl>
											<Input
												placeholder="T-Shirt, Cookie Box, etc."
												{...field}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="category"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Category</FormLabel>
										<Select
											value={field.value ?? ""}
											onValueChange={field.onChange}>
											<FormControl>
												<SelectTrigger>
													<SelectValue placeholder="Select a category" />
												</SelectTrigger>
											</FormControl>
											<SelectContent>
												{itemCategories.map(({ id, label, icon: Icon }) => (
													<SelectItem key={id} value={id}>
														<span className="flex items-center gap-2">
															<Icon className="h-4 w-4" />
															{label}
														</span>
													</SelectItem>
												))}
											</SelectContent>
										</Select>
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
												placeholder="Describe your item..."
												{...field}
												className="min-h-20"
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="imageUrl"
								render={() => (
									<FormItem>
										<FormLabel>Image</FormLabel>
										<UploadImageComponent
											imageUrls={
												form.getValues("imageUrl")
													? [form.getValues("imageUrl")!]
													: []
											}
											setImageUrls={(imageUrls: string[]) => {
												if (imageUrls.length > 0) {
													form.setValue("imageUrl", imageUrls[0]);
												} else {
													form.setValue("imageUrl", undefined);
												}
											}}
											folder="items"
										/>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="price"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Price</FormLabel>
										<FormControl>
											<Input
												type="number"
												step="0.01"
												placeholder="0.00"
												value={
													field.value !== undefined
														? field.value.toString()
														: "0"
												}
												onChange={(e) => {
													const numericValue = parseFloat(e.target.value) || 0;
													field.onChange(numericValue);
												}}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="unitCost"
								render={({ field }) => (
									<FormItem>
										<div className="flex items-center gap-2">
											<FormLabel className="mb-0">Cost per Unit (Optional)</FormLabel>
											<InfoTooltip
												content="What one unit costs you to make or buy. Used only to calculate your profit and never shown to buyers. You can change it at any time, even after publishing."
												size={18}
											/>
										</div>
										<FormControl>
											<Input
												type="number"
												step="0.01"
												min={0}
												placeholder="Leave blank if unknown"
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

							<FormField
								control={form.control}
								name="limit"
								render={({ field }) => (
									<FormItem>
										<div className="flex items-center gap-2">
											<FormLabel className="mb-0">Inventory Cap (Optional)</FormLabel>
											<InfoTooltip
												content="Only set a cap if necessary. Leave blank for unlimited. After publishing, an item with no cap cannot get one later, and an existing cap can only increase. Caps are enforced based on real confirmed or picked-up orders, not carts or unpaid pending orders."
												size={18}
											/>
										</div>
										<FormControl>
											<Input
												type="number"
												step="1"
												min={limitIncreaseOnly ? currentItem.limit! : 1}
												placeholder={
													limitLocked
														? "Unlimited (cannot be changed)"
														: limitIncreaseOnly
															? `Min: ${currentItem.limit}`
															: "Leave blank for unlimited"
												}
												disabled={!!limitLocked}
												value={field.value ?? ""}
												onChange={(e) => {
													if (e.target.value === "") {
														// For items that must keep a limit, don't allow clearing
														if (limitIncreaseOnly) {
															field.onChange(currentItem.limit);
														} else {
															field.onChange(undefined);
														}
													} else {
														const parsed = parseInt(e.target.value);
														// For items that must keep a limit, enforce minimum
														if (limitIncreaseOnly && parsed < currentItem.limit!) {
															field.onChange(currentItem.limit);
														} else {
															field.onChange(parsed);
														}
													}
												}}
											/>
										</FormControl>
											<p className="text-sm text-muted-foreground">
												{limitLocked
													? "This item has no cap and cannot have one added after publishing."
													: limitIncreaseOnly
														? `Cap can only be increased (current: ${currentItem.limit}).`
														: "After publishing, existing item caps can only increase."}
											</p>
										<FormMessage />
									</FormItem>
								)}
							/>
						</div>
						<DialogFooter className="shrink-0 pt-4">
							<Button type="submit">
								{mode === "add" ? "Add Item" : "Save Changes"}
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
