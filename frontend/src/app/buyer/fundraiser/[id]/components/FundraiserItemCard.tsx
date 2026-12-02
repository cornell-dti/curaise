"use client";
import { useState, useRef, useEffect } from "react";
import type React from "react";

import type { CompleteItemSchema } from "common";
import type Decimal from "decimal.js";
import { Plus, Minus, Trash } from "lucide-react";
import type { z } from "zod";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { ItemCategoryBadge } from "@/app/buyer/fundraiser/[id]/components/ItemCategoryBadge";

export function FundraiserItemCard({
  item,
  amount,
  increment,
  decrement,
  isOutOfStock = false,
  disableIncrement = false,
  isPast,
  alwaysShowCard = false,
}: {
  item: z.infer<typeof CompleteItemSchema>;
  amount: number;
  increment: () => void;
  decrement: () => void;
  isOutOfStock?: boolean;
  disableIncrement?: boolean;
  isPast: boolean;
  // The phone layout is a plain tile with no quantity control (buyers tap
  // through to the item page). Set this where the control is the only way to
  // add an item, such as the seller's manual order dialog.
  alwaysShowCard?: boolean;
}) {
  const [showAmount, setShowAmount] = useState(false);
  const selectorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // click outside add/remove component
    function handleClickOutside(event: MouseEvent) {
      if (
        selectorRef.current &&
        !selectorRef.current.contains(event.target as Node) &&
        showAmount
      ) {
        handleClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showAmount]);

  const handlePlusClick = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card click event
    if (!showAmount) {
      setShowAmount(true);
    } else {
      increment();
    }
  };

  const handleMinusClick = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card click event
    if (amount > 1) {
      decrement();
    } else {
      setShowAmount(false);
    }
  };

  const handleClose = () => {
    setTimeout(() => {
      setShowAmount(false);
    }, 300);
  };

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card click event
    setShowAmount(true);
    if (amount === 0) {
      increment();
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card click event
    setTimeout(() => {
      setShowAmount(false);
      decrement();
    }, 300);
  };

  return (
    <>
      {/* Mobile: Simple list style like fundraisers */}
      <div
        className={cn(
          "flex flex-col gap-[15px] w-full",
          alwaysShowCard ? "hidden" : "md:hidden",
        )}
      >
        {/* Image */}
        <div className="bg-white h-[240px] rounded-md shadow-[2px_2px_5px_0px_rgba(140,140,140,0.25)] overflow-hidden relative">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl || "/placeholder.svg"}
              alt={item.name}
              fill
              className="object-cover"
              style={{ objectFit: "cover" }}
            />
          ) : (
            <div className="w-full h-full bg-gray-200" />
          )}
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <span className="text-white font-semibold text-lg">Out of Stock</span>
            </div>
          )}
          <ItemCategoryBadge
            category={item.category}
            size="sm"
            className="absolute top-2 left-2"
          />
        </div>

        {/* Title and Price */}
        <div className="flex flex-col gap-1">
          <h3 className="text-[20px] font-semibold leading-6 text-black">
            {item.name}
          </h3>
          <p className="text-base font-normal leading-6 text-[#545454]">
            ${Number(item.price).toFixed(2)}
          </p>
        </div>
      </div>

      {/* Desktop: Card style */}
      <div
        className={cn(
          "border rounded-md flex-col overflow-hidden h-full hover:scale-105 transition-transform duration-150",
          alwaysShowCard ? "flex" : "hidden md:flex",
        )}
      >
        <div className="relative w-full h-48 bg-gray-200">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl || "/placeholder.svg"}
              alt={item.name}
              fill
              className="object-cover"
              style={{ objectFit: "cover" }}
            />
          ) : (
            <div className="w-full h-full bg-gray-200" />
          )}
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <span className="text-white font-semibold text-lg">Out of Stock</span>
            </div>
          )}
          <ItemCategoryBadge
            category={item.category}
            className="absolute top-3 left-3"
          />
        </div>

        <div className="flex-1 p-4">
          <h3 className="font-semibold text-[20px]">{item.name}</h3>
          <div className="flex items-center justify-between mt-1">
            <p className="font-[400] text-muted-foreground">{`$${Number(
              item.price,
            ).toFixed(2)}`}</p>

            {/* add item component */}
            {!isPast && (
              <div className="relative">
                <div
                  ref={selectorRef}
                  className={cn(
                    "quantity-selector flex items-center justify-center bg-[#404040] rounded-full h-8 shadow-sm",
                    showAmount ? "w-24" : "w-8",
                    "origin-right overflow-hidden whitespace-nowrap transition-all duration-300 ease-out",
                  )}
                >
                  {showAmount ? (
                    <>
                      {amount > 1 ? (
                        <button
                          onClick={handleMinusClick}
                          className="p-2 mx-1 hover:bg-gray-600 rounded-full transition-colors flex-shrink-0"
                        >
                          <Minus className="w-4 h-4 text-white" />
                        </button>
                      ) : (
                        <button
                          onClick={handleRemove}
                          className="p-2 mx-1 hover:bg-gray-600 rounded-full transition-colors flex-shrink-0"
                        >
                          <Trash className="w-4 h-4 text-white" />
                        </button>
                      )}
                      <span className="px-2 font-medium text-white text-center flex-shrink-0">
                        {amount}
                      </span>
                      <button
                        onClick={handlePlusClick}
                        disabled={disableIncrement}
                        className={cn(
                          "p-2 mx-1 rounded-full transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed",
                          !disableIncrement && "hover:bg-gray-600",
                        )}
                      >
                        <Plus className="w-4 h-4 text-white" />
                      </button>
                    </>
                  ) : amount > 0 ? (
                    <span
                      className="px-2 font-medium text-white text-center flex-shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpen(e);
                      }}
                    >
                      {amount}
                    </span>
                  ) : (
                    <button
                      onClick={handleOpen}
                      disabled={isOutOfStock || disableIncrement}
                      className={cn(
                        "p-2 mx-auto rounded-full transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed",
                        !(isOutOfStock || disableIncrement) && "hover:bg-gray-600",
                      )}
                    >
                      <Plus className="w-4 h-4 text-white" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
