import { Request, Response } from "express-serve-static-core";
import { OrderRouteParams } from "./order.types";
import {
  completeOrderPickup,
  confirmOrderPayment,
  createOrder,
  getOrder,
  getUnremindedPickupOrders,
  getUnremindedUnpaidOrders,
  markOrderPaymentReminded,
  markOrderPickupReminded,
  undoOrderPickup,
  updateOrderReferral,
  InvalidOrderReferralError,
  isWithinPickupUndoWindow,
} from "./order.services";
import {
  BasicOrderSchema,
  CompleteOrderSchema,
  CreateOrderBody,
  UpdateOrderReferralBody,
} from "common";
import { getFundraiser } from "../fundraiser/fundraiser.services";
import { z } from "zod";
import {
  sendOrderConfirmation,
  sendPaymentReminderEmail,
  sendPickupReminderEmail,
} from "../../utils/email";

export const getOrderHandler = async (
  req: Request<OrderRouteParams, any, {}, {}>,
  res: Response,
) => {
  const order = await getOrder(req.params.id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  if (
    // Check if user is buyer of order
    order.buyerId !== res.locals.user!.id &&
    // Check if user is admin of fundraiser's organization
    !order.fundraiser.organization.admins.some(
      (admin) => admin.id === res.locals.user!.id,
    )
  ) {
    res.status(403).json({ message: "Unauthorized to view order" });
    return;
  }

  // remove irrelevant fields from returned order
  const parsedOrder = CompleteOrderSchema.safeParse(order);
  if (!parsedOrder.success) {
    res.status(500).json({ message: "Couldn't parse order" });
    return;
  }
  const cleanedOrder = parsedOrder.data;

  res.status(200).json({ message: "Order retrieved", data: cleanedOrder });
};

export const createOrderHandler = async (
  req: Request<{}, any, z.infer<typeof CreateOrderBody>, {}>,
  res: Response,
) => {
  const fundraiser = await getFundraiser(req.body.fundraiserId);
  if (!fundraiser) {
    res.status(404).json({ message: "Fundraiser not found" });
    return;
  }

  const isFundraiserAdmin = fundraiser.organization.admins.some(
    (admin) => admin.id === res.locals.user!.id,
  );
  const isManualOrder = isFundraiserAdmin && req.body.buyerName !== undefined;

  if (fundraiser.buyingStartsAt > new Date()) {
    res
      .status(400)
      .json({ message: "Fundraiser buying period has not started" });
    return;
  }
  if (fundraiser.buyingEndsAt < new Date() && !isManualOrder) {
    res.status(400).json({ message: "Fundraiser buying period has ended" });
    return;
  }

  if (req.body.markAsPickedUp && !isFundraiserAdmin) {
    res.status(403).json({ message: "Unauthorized to mark order as picked up" });
    return;
  }

  // Only sellers entering a manual order may record a different buyer
  if ((req.body.buyerName || req.body.buyerNetId) && !isFundraiserAdmin) {
    res.status(403).json({ message: "Unauthorized to set buyer details" });
    return;
  }

  let order;
  try {
    order = await createOrder({
      ...req.body,
      buyerId: res.locals.user!.id,
      markAsPickedUp: req.body.markAsPickedUp === true && isFundraiserAdmin,
      allowOverLimit: isManualOrder,
    });
  } catch (error) {
    res.status(400).json({
      message: error instanceof Error ? error.message : "Failed to create order",
    });
    return;
  }
  if (!order) {
    res.status(500).json({ message: "Failed to create order" });
    return;
  }

  // remove irrelevant fields from returned order
  const parsedOrder = BasicOrderSchema.safeParse(order);
  if (!parsedOrder.success) {
    res.status(500).json({ message: "Couldn't parse order" });
    return;
  }
  const cleanedOrder = parsedOrder.data;

  // TODO: ADD LOGIC TO SEND EMAIL WITH QR CODE
  // For now, just send email to buyer with order details without QR code
  try {
    await sendOrderConfirmation(cleanedOrder);
    console.log("Order confirmation email sent");
  } catch (error) {
    console.error("Failed to send order confirmation email:", error);
  }

  res.status(201).json({ message: "Order created", data: cleanedOrder });
};

export const completeOrderPickupHandler = async (
  req: Request<OrderRouteParams, any, {}, {}>,
  res: Response,
) => {
  const order = await getOrder(req.params.id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  if (
    // Check if user is admin of fundraiser's organization
    !order.fundraiser.organization.admins.some(
      (admin) => admin.id === res.locals.user!.id,
    )
  ) {
    res.status(403).json({ message: "Unauthorized to complete order pickup" });
    return;
  }

  let completedOrder;
  try {
    completedOrder = order.pickedUp
      ? order
      : await completeOrderPickup(req.params.id);
  } catch (error) {
    res.status(400).json({
      message:
        error instanceof Error ? error.message : "Failed to complete order pickup",
    });
    return;
  }
  if (!completedOrder) {
    res.status(500).json({ message: "Failed to complete order pickup" });
    return;
  }

  // remove irrelevant fields from returned order
  const parsedOrder = BasicOrderSchema.safeParse(completedOrder);
  if (!parsedOrder.success) {
    res.status(500).json({ message: "Couldn't parse order" });
    return;
  }
  const cleanedOrder = parsedOrder.data;

  res
    .status(200)
    .json({ message: "Order pickup completed", data: cleanedOrder });
};

export const undoOrderPickupHandler = async (
  req: Request<OrderRouteParams, any, {}, {}>,
  res: Response,
) => {
  const order = await getOrder(req.params.id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  if (
    // Check if user is admin of fundraiser's organization
    !order.fundraiser.organization.admins.some(
      (admin) => admin.id === res.locals.user!.id,
    )
  ) {
    res.status(403).json({ message: "Unauthorized to undo order pickup" });
    return;
  }

  // Ensure order is shown as pickedUp
  if (!order.pickedUp) {
    res.status(400).json({ message: "Order is not eligible for undo" });
    return;
  }

  // Ensure order is trying to be undone within 1 minute
  // (measured from pickedUpAt, so editing e.g. the referrer doesn't reopen it)
  if (!isWithinPickupUndoWindow(order.pickedUpAt)) {
    res
      .status(400)
      .json({ message: "You are no longer eligible to change pickup status." });
    return;
  }

  const undoneOrder = await undoOrderPickup(req.params.id);
  if (!undoneOrder) {
    res.status(500).json({ message: "Failed to undo order pickup" });
    return;
  }

  // remove irrelevant fields from returned order
  const parsedOrder = BasicOrderSchema.safeParse(undoneOrder);
  if (!parsedOrder.success) {
    res.status(500).json({ message: "Couldn't parse order" });
    return;
  }
  const cleanedOrder = parsedOrder.data;

  res.status(200).json({ message: "Order pickup undone", data: cleanedOrder });
};

export const confirmOrderPaymentHandler = async (
  req: Request<OrderRouteParams, any, {}, {}>,
  res: Response,
) => {
  const order = await getOrder(req.params.id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  if (
    // Check if user is admin of fundraiser's organization
    !order.fundraiser.organization.admins.some(
      (admin) => admin.id === res.locals.user!.id,
    )
  ) {
    res.status(403).json({ message: "Unauthorized to confirm order payment" });
    return;
  }

  let confirmedOrder;
  try {
    confirmedOrder = await confirmOrderPayment(req.params.id);
  } catch (error) {
    res.status(400).json({
      message:
        error instanceof Error ? error.message : "Failed to confirm order payment",
    });
    return;
  }
  if (!confirmedOrder) {
    res.status(500).json({ message: "Failed to confirm order payment" });
    return;
  }

  // remove irrelevant fields from returned order
  const parsedOrder = BasicOrderSchema.safeParse(confirmedOrder);
  if (!parsedOrder.success) {
    res.status(500).json({ message: "Couldn't parse order" });
    return;
  }
  const cleanedOrder = parsedOrder.data;

  res
    .status(200)
    .json({ message: "Order payment confirmed", data: cleanedOrder });
};

export const updateOrderReferralHandler = async (
  req: Request<
    OrderRouteParams,
    any,
    z.infer<typeof UpdateOrderReferralBody>,
    {}
  >,
  res: Response,
) => {
  const order = await getOrder(req.params.id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  if (
    // Only admins of the fundraiser's organization may re-attribute an order
    !order.fundraiser.organization.admins.some(
      (admin) => admin.id === res.locals.user!.id,
    )
  ) {
    res.status(403).json({ message: "Unauthorized to update order referral" });
    return;
  }

  let updatedOrder;
  try {
    updatedOrder = await updateOrderReferral(
      req.params.id,
      req.body.referralId,
      res.locals.user!.id,
    );
  } catch (error) {
    if (error instanceof InvalidOrderReferralError) {
      res.status(400).json({ message: error.message });
      return;
    }
    throw error;
  }

  const parsedOrder = CompleteOrderSchema.safeParse(updatedOrder);
  if (!parsedOrder.success) {
    res.status(500).json({ message: "Couldn't parse order" });
    return;
  }

  res
    .status(200)
    .json({ message: "Order referral updated", data: parsedOrder.data });
};

export const sendPaymentRemindersHandler = async (
  req: Request,
  res: Response,
) => {
  const orders = await getUnremindedUnpaidOrders();

  let sent = 0;
  let failed = 0;

  for (const order of orders) {
    const parsed = BasicOrderSchema.safeParse(order);
    if (!parsed.success) {
      failed++;
      continue;
    }

    try {
      await sendPaymentReminderEmail(parsed.data);
      await markOrderPaymentReminded(order.id);
      sent++;
    } catch (error) {
      console.error(
        `Failed to send payment reminder for order ${order.id}:`,
        error,
      );
      failed++;
    }
  }

  res.status(200).json({
    message: "Payment reminders processed",
    data: { total: orders.length, sent, failed },
  });
};

export const sendPickupRemindersHandler = async (
  req: Request,
  res: Response,
) => {
  const orders = await getUnremindedPickupOrders();

  let sent = 0;
  let failed = 0;

  for (const order of orders) {
    const parsed = BasicOrderSchema.safeParse(order);
    if (!parsed.success) {
      failed++;
      continue;
    }

    try {
      await sendPickupReminderEmail(parsed.data);
      await markOrderPickupReminded(order.id);
      sent++;
    } catch (error) {
      console.error(
        `Failed to send pickup reminder for order ${order.id}:`,
        error,
      );
      failed++;
    }
  }

  res.status(200).json({
    message: "Pickup reminders processed",
    data: { total: orders.length, sent, failed },
  });
};
