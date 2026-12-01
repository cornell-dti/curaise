"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient } from "@/utils/supabase/client";
import { authFetcher } from "@/lib/fetcher";
import { CompleteOrderSchema } from "common/schemas/order";
import { z } from "zod";
import { toast } from "sonner";
import { mutate } from "swr";

type Order = z.infer<typeof CompleteOrderSchema>;

const fetchOrders = authFetcher(CompleteOrderSchema.array());
const fetchOrder = authFetcher(CompleteOrderSchema);

interface OrdersContextValue {
  orders: Order[];
  setOrderPickedUp: (orderId: string, pickedUp: boolean) => void;
  setOrderPaymentConfirmed: (orderId: string) => void;
}

const OrdersContext = createContext<OrdersContextValue | null>(null);

// Single source of truth for all the orders inside the fundraiser seller page
export function OrdersProvider({
  initialOrders,
  fundraiserId,
  token,
  children,
}: {
  initialOrders: Order[];
  fundraiserId: string;
  token: string;
  children: React.ReactNode;
}) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  const reloadOrders = useCallback(async () => {
    try {
      const fresh = await fetchOrders(`/fundraiser/${fundraiserId}/orders`);
      setOrders(fresh);
    } catch (error) {
      console.error("Error reloading orders:", error);
    }
  }, [fundraiserId]);

  const setOrderPickedUp = useCallback((orderId: string, pickedUp: boolean) => {
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, pickedUp } : order
      )
    );
    mutate<Order>(
      `/order/${orderId}`,
      (current) => current && { ...current, pickedUp },
      false
    );
  }, []);

  const setOrderPaymentConfirmed = useCallback((orderId: string) => {
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, paymentStatus: "CONFIRMED" } : order
      )
    );
    mutate<Order>(
      `/order/${orderId}`,
      (current) => current && { ...current, paymentStatus: "CONFIRMED" },
      false
    );
  }, []);

  useEffect(() => {
    let isCancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const setupRealtime = async () => {
      const { data } = await supabase.auth.getSession();
      const realtimeToken = data.session?.access_token ?? token;
      if (!realtimeToken) {
        return;
      }

      supabase.realtime.setAuth(realtimeToken);
      if (isCancelled) return;

      channel = supabase
        .channel(`orders-${fundraiserId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "orders",
            filter: `fundraiser_id=eq.${fundraiserId}`,
          },
          async (payload) => {
            let newOrder: Order;
            try {
              newOrder = await fetchOrder(`/order/${payload.new.id}`);
            } catch (error) {
              console.error("Error fetching new order:", error);
              return;
            }
            setOrders((prev) =>
              prev.some((order) => order.id === newOrder.id)
                ? prev
                : [newOrder, ...prev]
            );
            toast.success("New order received!", {
              position: "bottom-right",
              duration: 4000,
            });
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "orders",
          },
          (payload) => {
            const row = payload.new;
            const applyRow = (order: Order): Order => ({
              ...order,
              pickedUp: row.picked_up ?? order.pickedUp,
              paymentStatus: row.payment_status ?? order.paymentStatus,
              paymentMethod: row.payment_method ?? order.paymentMethod,
            });
            setOrders((prev) =>
              prev.map((order) => (order.id === row.id ? applyRow(order) : order))
            );
            mutate<Order>(
              `/order/${row.id}`,
              (current) => current && applyRow(current),
              false
            );
          }
        )
        .on(
          "postgres_changes",
          {
            event: "DELETE",
            schema: "public",
            table: "orders",
          },
          (payload) => {
            setOrders((prev) => prev.filter((o) => o.id !== payload.old.id));
          }
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            void reloadOrders();
          }
        });
    };

    void setupRealtime();

    return () => {
      isCancelled = true;
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [fundraiserId, token, supabase, reloadOrders]);

  const value = useMemo(
    () => ({ orders, setOrderPickedUp, setOrderPaymentConfirmed }),
    [orders, setOrderPickedUp, setOrderPaymentConfirmed]
  );

  return (
    <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrdersContext);
  if (!context) {
    throw new Error("useOrders must be used within an OrdersProvider");
  }
  return context;
}
