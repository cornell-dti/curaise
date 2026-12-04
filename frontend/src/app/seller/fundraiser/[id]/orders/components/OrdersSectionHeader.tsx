"use client";

import { ManualOrderModal } from "./ManualOrderModal";
import { CompleteItemSchema } from "common";
import { z } from "zod";
import { useRouter } from "next/navigation";

type Item = z.infer<typeof CompleteItemSchema>;

interface OrdersSectionHeaderProps {
  fundraiserId: string;
  fundraiserName: string;
  zelleRecipient?: string | null;
  zelleQrUrl?: string | null;
  items: Item[];
  token: string;
  isPast: boolean;
}

export function OrdersSectionHeader({
  fundraiserId,
  fundraiserName,
  zelleRecipient,
  zelleQrUrl,
  items,
  token,
  isPast,
}: OrdersSectionHeaderProps) {
  const router = useRouter();

  // When new order is created, resfresh as the orders list will be updated
  const handleOrderCreated = () => {
    router.refresh();
  };

  return (
    <div className="flex items-center justify-between mb-6">
      <h2 className="text-xl font-bold">Orders</h2>
      <ManualOrderModal
        fundraiserId={fundraiserId}
        fundraiserName={fundraiserName}
        zelleRecipient={zelleRecipient}
        zelleQrUrl={zelleQrUrl}
        items={items}
        token={token}
        onOrderCreated={handleOrderCreated}
        isPast={isPast}
      />
    </div>
  );
}
