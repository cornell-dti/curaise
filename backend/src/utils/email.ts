import FormData from "form-data";
import Mailgun from "mailgun.js";
import { z } from "zod";
import {
  BasicOrderSchema,
  BasicFundraiserSchema,
  UserSchema,
  AnnouncementSchema,
  CompleteOrganizationSchema,
} from "common";
import { addDays, format, isSameDay } from "date-fns";
import { TZDate } from "@date-fns/tz";
import { Decimal } from "decimal.js";
import { escapeHtml } from "./html";

type Order = z.infer<typeof BasicOrderSchema>;

// Configuration
const MAILGUN_DOMAIN = process.env.MAILGUN_DOMAIN || "curaise.app";
const MAILGUN_API_KEY = process.env.MAILGUN_API_KEY || "";
const FUNDRAISER_TIME_ZONE = "America/New_York";

// Initialize Mailgun client
const initMailgun = async () => {
  try {
    const mailgun = new Mailgun(FormData);
    return mailgun.client({
      username: "api",
      key: MAILGUN_API_KEY,
    });
  } catch (error) {
    console.error("Failed to initialize Mailgun:", error);
    throw error;
  }
};

/**
 * Send an email using Mailgun
 */
export const sendEmail = async (options: {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
}): Promise<any> => {
  const { to, subject, text, html, from } = options;

  try {
    const mg = await initMailgun();

    const messageData = {
      from: from || `CURaise Team <postmaster@${MAILGUN_DOMAIN}>`,
      to,
      subject,
      text: text || "",
      html: html || "",
    };

    console.log("Sending email with domain:", MAILGUN_DOMAIN);
    const result = await mg.messages.create(MAILGUN_DOMAIN, messageData);
    console.log("Email sent successfully:", result.id);
    return result;
  } catch (error) {
    console.error("Failed to send email:", error);
    throw error;
  }
};

/**
 * Send organization invitation emails to administrators
 */
export const sendOrganizationInviteEmail = async (options: {
  organization: z.infer<typeof CompleteOrganizationSchema>;
  creator: z.infer<typeof UserSchema>;
  invitedAdmins: z.infer<typeof UserSchema>[];
}): Promise<void> => {
  const { organization, creator, invitedAdmins } = options;

  const subject = `You've Been Invited to Manage ${organization.name} on Curaise`;

  for (const admin of invitedAdmins) {
    const text = `
    Hello ${admin.name},

    ${creator.name} has invited you to be an administrator for ${
      organization.name
    } on Curaise.

    Organization Details:
    Name: ${organization.name}
    Description: ${organization.description}
    ${organization.websiteUrl ? `Website: ${organization.websiteUrl}` : ""}

    To manage this organization, please log in to your Curaise account.
    
    Thank you,
    The Curaise Team
  `;

    const html = `
    <h1>You've Been Invited to Manage ${escapeHtml(organization.name)}</h1>
    
    <p>Hello ${escapeHtml(admin.name)},</p>
    
    <p>${escapeHtml(creator.name)} has invited you to be an administrator for <strong>${
      escapeHtml(organization.name)
    }</strong> on Curaise.</p>

    <h2>Organization Details</h2>
    <ul>
      <li><strong>Name:</strong> ${escapeHtml(organization.name)}</li>
      <li><strong>Description:</strong> ${escapeHtml(organization.description)}</li>
      ${
        organization.websiteUrl
          ? `<li><strong>Website:</strong> <a href="${escapeHtml(organization.websiteUrl)}">${escapeHtml(organization.websiteUrl)}</a></li>`
          : ""
      }
    </ul>
    
    <p>To manage this organization, please <a href="https://www.curaise.app">log in to your Curaise account</a>.</p>
    
    <p>Thank you,<br>
    The Curaise Team</p>
  `;

    try {
      await sendEmail({
        to: admin.email,
        subject,
        text,
        html,
      });

      console.log(`Invitation email sent to ${admin.email}`);
    } catch (error) {
      console.error(
        `Failed to send invitation email to ${admin.email}:`,
        error,
      );
      // Continue sending to other admins even if one fails
    }
  }
};

/**
 * Send organization invitation emails to pending administrators (users who don't have accounts yet)
 */
export const sendPendingAdminInviteEmail = async (options: {
  organization: z.infer<typeof CompleteOrganizationSchema>;
  creator: z.infer<typeof UserSchema>;
  pendingAdminEmails: string[];
}): Promise<void> => {
  const { organization, creator, pendingAdminEmails } = options;

  const subject = `You've Been Invited to Manage ${organization.name} on Curaise`;

  for (const email of pendingAdminEmails) {
    const text = `
    Hello,

    ${creator.name} has invited you to be an administrator for ${
      organization.name
    } on Curaise.

    Organization Details:
    Name: ${organization.name}
    Description: ${organization.description}
    ${organization.websiteUrl ? `Website: ${organization.websiteUrl}` : ""}

    To accept this invitation and manage this organization, please sign up for a Curaise account at https://www.curaise.app

    Once you register with this email address (${email}), you'll automatically be granted administrator access to ${
      organization.name
    }.

    Thank you,
    The Curaise Team
  `;

    const html = `
    <h1>You've Been Invited to Manage ${escapeHtml(organization.name)}</h1>

    <p>Hello,</p>

    <p>${escapeHtml(creator.name)} has invited you to be an administrator for <strong>${
      escapeHtml(organization.name)
    }</strong> on Curaise.</p>

    <h2>Organization Details</h2>
    <ul>
      <li><strong>Name:</strong> ${escapeHtml(organization.name)}</li>
      <li><strong>Description:</strong> ${escapeHtml(organization.description)}</li>
      ${
        organization.websiteUrl
          ? `<li><strong>Website:</strong> <a href="${escapeHtml(organization.websiteUrl)}">${escapeHtml(organization.websiteUrl)}</a></li>`
          : ""
      }
    </ul>

    <p>To accept this invitation and manage this organization, please <a href="https://www.curaise.app">sign up for a Curaise account</a>.</p>

    <p>Once you register with this email address (<strong>${escapeHtml(email)}</strong>), you'll automatically be granted administrator access to ${
      escapeHtml(organization.name)
    }.</p>

    <p>Thank you,<br>
    The Curaise Team</p>
  `;

    try {
      await sendEmail({
        to: email,
        subject,
        text,
        html,
      });

      console.log(`Pending admin invitation email sent to ${email}`);
    } catch (error) {
      console.error(
        `Failed to send pending admin invitation email to ${email}:`,
        error,
      );
      // Continue sending to other emails even if one fails
    }
  }
};

/**
 * Send announcement emails to multiple recipients
 */
export const sendAnnouncementEmail = async (options: {
  fundraiser: z.infer<typeof BasicFundraiserSchema>;
  announcement: z.infer<typeof AnnouncementSchema>;
  recipients: z.infer<typeof UserSchema>[];
}): Promise<void> => {
  const { fundraiser, announcement, recipients } = options;

  const subject = `New Announcement: ${fundraiser.name}`;

  // Format pickup events information
  const pickupEventsText =
    fundraiser.pickupEvents.length > 0
      ? fundraiser.pickupEvents
          .map(
            (event, index) =>
              `Event ${index + 1}: ${
                event.location
              } (${event.startsAt.toLocaleDateString()} to ${event.endsAt.toLocaleDateString()})`,
          )
          .join("\n    ")
      : "No pickup events scheduled";

  const pickupEventsHtml =
    fundraiser.pickupEvents.length > 0
      ? fundraiser.pickupEvents
          .map(
            (event, index) =>
              `<p><strong>Event ${index + 1}:</strong> ${escapeHtml(event.location)}<br/>
        <strong>Time:</strong> ${event.startsAt.toLocaleDateString()} to ${event.endsAt.toLocaleDateString()}</p>`,
          )
          .join("")
      : "<p>No pickup events scheduled</p>";

  const text = `
    New Announcement for ${fundraiser.name}
    
    ${announcement.message}
    
    Pickup Information:
    ${pickupEventsText}
    
    This is an automated message. Please do not reply.
  `;

  const html = `
    <h1>New Announcement for ${escapeHtml(fundraiser.name)}</h1>

    <div style="padding: 15px; background-color: #f5f5f5; border-left: 4px solid #3498db; margin: 20px 0;">
      <p>${escapeHtml(announcement.message)}</p>
    </div>
    
    <h2>Pickup Information</h2>
    ${pickupEventsHtml}
    
    <p style="color: #777; font-size: 0.9em;">This is an automated message. Please do not reply.</p>
  `;

  // Extract unique email addresses to avoid duplicate emails
  const uniqueEmails = [...new Set(recipients.map((user) => user.email))];

  try {
    await sendEmail({
      to: uniqueEmails,
      subject,
      text,
      html,
    });

    console.log(`Announcement email sent to ${uniqueEmails.length} recipients`);
  } catch (error) {
    console.error("Failed to send announcement emails:", error);
    throw error;
  }
};

/**
 * Send Venmo email forwarding setup instructions
 */
export const sendVenmoSetupEmail = async (options: {
  venmoEmail: string;
  fundraiserName: string;
}): Promise<void> => {
  const { venmoEmail, fundraiserName } = options;

  const subject = `Action Required: Set Up Email Forwarding for ${fundraiserName}`;

  const text = `
    Hello,

    You need to set up email forwarding for your Venmo account to use it with ${fundraiserName} on CURaise.

    Open this email on a desktop browser and follow the steps to add CURaise's email address as a valid forwarding address:

    1. In the top right corner, click on Settings > See all settings, then click on the Forwarding and POP/IMAP tab.
    2. Click on the Add a forwarding address button.
    3. Enter postmaster@curaise.app
    4. Please wait a minute, then refresh this page. CURaise will have auto-confirmed you have permission to forward to this address.

    Now follow the steps below to create a forwarding filter just for the Venmo emails:

    1. Navigate to the Search bar, click on the filter icon on the right-hand side.
    2. Enter venmo@venmo.com in the From field.
    3. Near the bottom of that window, click on the Create filter button.
    4. Enable the Forward it to option and select postmaster@curaise.app
    5. Click Create filter and you're done. All future emails will be automatically processed and turned into transactions by CURaise.

    Questions? Contact our support team.

    Thank you,
    The CURaise Team
  `;

  const html = `
    <h1>Action Required: Set Up Email Forwarding</h1>

    <p>Hello,</p>

    <p>You need to set up email forwarding for your Venmo account to use it with <strong>${escapeHtml(fundraiserName)}</strong> on CURaise.</p>

    <p>Open this email on a desktop browser and follow the steps to add CURaise's email address as a valid forwarding address:</p>

    <ol>
      <li>In the top right corner, click on <strong>Settings &gt; See all settings</strong>, then click on the <strong>Forwarding and POP/IMAP</strong> tab.</li>
      <li>Click on the <strong>Add a forwarding address</strong> button.</li>
      <li>Enter <strong>postmaster@curaise.app</strong></li>
    </ol>

    <p>Now follow the steps below to create a forwarding filter just for the Venmo emails:</p>

    <ol>
      <li>Navigate to the <strong>Search bar</strong>, click on the filter icon on the right-hand side.</li>
      <li>Enter <strong>venmo@venmo.com</strong> in the From field.</li>
      <li>Near the bottom of that window, click on the <strong>Create filter</strong> button.</li>
      <li>Enable the <strong>Forward it to</strong> option and select <strong>postmaster@curaise.app</strong></li>
      <li>Click <strong>Create filter</strong> and you're done. All future emails will be automatically processed and turned into transactions by CURaise.</li>
    </ol>

    <p>Questions? Contact our support team.</p>

    <p>Thank you,<br>
    The CURaise Team</p>
  `;

  try {
    await sendEmail({
      to: venmoEmail,
      subject,
      text,
      html,
    });

    console.log(`Venmo setup email sent to ${venmoEmail}`);
  } catch (error) {
    console.error(`Failed to send Venmo setup email to ${venmoEmail}:`, error);
    throw error;
  }
};

/**
 * Send payment reminder email to a buyer with an unpaid order
 */
export const sendPaymentReminderEmail = async (order: Order): Promise<any> => {
  const { buyer, fundraiser } = order;

  const subject = `Payment Reminder - ${fundraiser.name}`;

  const orderDateFormatted = format(order.createdAt, "MMMM d, yyyy");

  const text = `
    Hi ${buyer.name},

    This is a friendly reminder that your order #${order.id} for ${fundraiser.name} placed on ${orderDateFormatted} has not been paid yet.

    Please complete your payment via Venmo to finalize your order.

    If you have already paid, please disregard this email — it may take some time for us to verify your payment.

    Thank you,
    The CURaise Team
  `;

  const html = `
    <h1>Payment Reminder</h1>

    <p>Hi ${escapeHtml(buyer.name)},</p>

    <p>This is a friendly reminder that your order <strong>#${order.id}</strong> for <strong>${escapeHtml(fundraiser.name)}</strong> placed on ${orderDateFormatted} has not been paid yet.</p>

    <p>Please complete your payment via Venmo to finalize your order.</p>

    <p>If you have already paid, please disregard this email — it may take some time for us to verify your payment.</p>

    <p>Thank you,<br>
    The CURaise Team</p>
  `;

  return sendEmail({
    to: buyer.email,
    subject,
    text,
    html,
  });
};

/**
 * Notify a buyer that their Venmo payment didn't match the order total
 */
export const sendPaymentMismatchEmail = async (options: {
  buyer: { name: string; email: string };
  fundraiserName: string;
  orderId: string;
  expectedAmount: Decimal;
  paidAmount: Decimal;
}): Promise<any> => {
  const { buyer, fundraiserName, orderId, expectedAmount, paidAmount } =
    options;

  const subject = `Payment Amount Mismatch - ${fundraiserName}`;
  const expectedFormatted = expectedAmount.toFixed(2);
  const paidFormatted = paidAmount.toFixed(2);
  const instruction = paidAmount.lessThan(expectedAmount)
    ? "Please send the remaining balance via Venmo so we can confirm your order."
    : "You paid more than the order total, so the organization will follow up with you about the difference.";

  const text = `
    Hi ${buyer.name},

    We received your Venmo payment of $${paidFormatted} for order #${orderId} (${fundraiserName}), but your order total is $${expectedFormatted}.

    ${instruction} If you believe this is a mistake, reply to this email or contact the organization directly.

    Thank you,
    The CURaise Team
  `;

  const html = `
    <h1>Payment Amount Mismatch</h1>

    <p>Hi ${escapeHtml(buyer.name)},</p>

    <p>We received your Venmo payment of <strong>$${paidFormatted}</strong> for order <strong>#${orderId}</strong> (${escapeHtml(fundraiserName)}), but your order total is <strong>$${expectedFormatted}</strong>.</p>

    <p>${instruction} If you believe this is a mistake, reply to this email or contact the organization directly.</p>

    <p>Thank you,<br>
    The CURaise Team</p>
  `;

  return sendEmail({
    to: buyer.email,
    subject,
    text,
    html,
  });
};

/**
 * Send pickup reminder emails to buyers of fundraisers that are occurring tomorrow
 */
export const sendPickupReminderEmail = async (order: Order): Promise<any> => {
  const { buyer, fundraiser } = order;

  const tomorrow = addDays(TZDate.tz(FUNDRAISER_TIME_ZONE), 1);
  const pickupEvent =
    fundraiser.pickupEvents.find((event) =>
      isSameDay(new TZDate(event.startsAt, FUNDRAISER_TIME_ZONE), tomorrow)
    ) ?? fundraiser.pickupEvents[0];
  const subject = `Pickup Reminder - ${fundraiser.name}`;

  const pickupStart = new TZDate(pickupEvent.startsAt, FUNDRAISER_TIME_ZONE);
  const pickupEnd = new TZDate(pickupEvent.endsAt, FUNDRAISER_TIME_ZONE);
  const pickupTimeFormatted = format(pickupStart, "h:mm a");
  const pickupEndTimeFormatted = format(pickupEnd, "h:mm a");
  const pickupDateFormatted = format(pickupStart, "EEEE, MMMM d, yyyy");

  const text = `
    Hi ${buyer.name},

    This is a friendly reminder that pickup for your order #${order.id} from ${fundraiser.name} is tomorrow, ${pickupDateFormatted}, from ${pickupTimeFormatted} to ${pickupEndTimeFormatted} at ${pickupEvent.location}.

    If you have already picked up your order, please disregard this email.

    Thank you,
    The CURaise Team
  `;

  const html = `
    <h1>Pickup Reminder</h1>

    <p>Hi ${escapeHtml(buyer.name)},</p>

    <p>This is a friendly reminder that pickup for your order <strong>#${order.id}</strong> from <strong>${escapeHtml(fundraiser.name)}</strong> is tomorrow, <strong>${pickupDateFormatted}</strong>, from <strong>${pickupTimeFormatted}</strong> to <strong>${pickupEndTimeFormatted}</strong> at <strong>${escapeHtml(pickupEvent.location)}</strong>.</p>

    <p>If you have already picked up your order, please disregard this email.</p>

    <p>Thank you,<br>
    The CURaise Team</p>
  `;

  return sendEmail({
    to: buyer.email,
    subject,
    text,
    html,
  });
};

/**
 * Send order confirmation email to a buyer
 */
export const sendOrderConfirmation = async (
  order: Order,
  payment: { zelleRecipient?: string | null; orderTotal?: string } = {},
): Promise<any> => {
  const { buyer, fundraiser } = order;

  // Zelle orders need to know where to send the money. Zelle is never
  // verified automatically, so the seller confirms it by hand.
  const zelleRecipient =
    order.paymentMethod === "ZELLE" ? payment.zelleRecipient : null;
  const zelleAmountText = payment.orderTotal
    ? `$${payment.orderTotal}`
    : "your order total";
  const zelleText = zelleRecipient
    ? `
    How to pay with Zelle:
    Send ${zelleAmountText} via Zelle to: ${zelleRecipient}
    Zelle payments are not verified automatically. The seller will confirm your payment manually.
`
    : "";
  const zelleHtml = zelleRecipient
    ? `
    <h2>How to Pay with Zelle</h2>
    <p>Send <strong>${escapeHtml(zelleAmountText)}</strong> via Zelle to: <strong>${escapeHtml(zelleRecipient)}</strong></p>
    <p>Zelle payments are not verified automatically. The seller will confirm your payment manually.</p>
`
    : "";

  const subject = `Order Confirmation - ${fundraiser.name}`;

  const paymentStatusMessage = {
    UNVERIFIABLE: "Please complete your payment.",
    PENDING: "Your payment is pending verification.",
    CONFIRMED: "Your payment has been confirmed.",
  }[order.paymentStatus];

  const paymentMethodText = {
    VENMO: "Venmo",
    ZELLE: "Zelle",
    OTHER: "Other payment method",
  }[order.paymentMethod];

  // Format order creation date
  const orderDateFormatted = format(order.createdAt, "MMMM d, yyyy");

  // Format pickup events information
  const pickupEventsText =
    fundraiser.pickupEvents.length > 0
      ? fundraiser.pickupEvents
          .map((event, index) => {
            const startsFormatted = format(
              event.startsAt,
              "EEEE, MMMM d, yyyy, h:mm a",
            );
            const endsFormatted = format(
              event.endsAt,
              "EEEE, MMMM d, yyyy, h:mm a",
            );
            return `Event ${index + 1}: ${
              event.location
            } (${startsFormatted} to ${endsFormatted})`;
          })
          .join("\n    ")
      : "No pickup events scheduled";

  const pickupEventsHtml =
    fundraiser.pickupEvents.length > 0
      ? fundraiser.pickupEvents
          .map((event, index) => {
            const startsFormatted = format(
              event.startsAt,
              "EEEE, MMMM d, yyyy, h:mm a",
            );
            const endsFormatted = format(
              event.endsAt,
              "EEEE, MMMM d, yyyy, h:mm a",
            );
            return `<p><strong>Event ${index + 1}:</strong> ${
              escapeHtml(event.location)
            }<br/>
        <strong>Pickup Window:</strong> ${startsFormatted} to ${endsFormatted}</p>`;
          })
          .join("")
      : "<p>No pickup events scheduled</p>";

  const text = `
    Thank you for your order #${order.id}!
    
    Fundraiser: ${fundraiser.name}
    Date: ${orderDateFormatted}
    Payment Method: ${paymentMethodText}
    Status: ${paymentStatusMessage}
    ${zelleText}
    Pickup Information:
    ${pickupEventsText}
    
    If you have any questions, please contact ${fundraiser.organization.name}.
  `;

  const html = `
    <h1>Thank You for Your Order!</h1>
    <p>Your order #${order.id} for ${escapeHtml(fundraiser.name)} has been received.</p>

    <h2>Order Details</h2>
    <p><strong>Date:</strong> ${orderDateFormatted}</p>
    <p><strong>Payment Method:</strong> ${paymentMethodText}</p>
    <p><strong>Status:</strong> ${paymentStatusMessage}</p>
    ${zelleHtml}
    <h2>Pickup Information</h2>
    ${pickupEventsHtml}

    <p>If you have any questions, please contact ${escapeHtml(fundraiser.organization.name)}.</p>
  `;

  return sendEmail({
    to: buyer.email,
    subject,
    text,
    html,
  });
};
