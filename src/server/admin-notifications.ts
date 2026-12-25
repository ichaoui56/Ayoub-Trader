import "server-only";

import type { Prisma } from "@prisma/client";
import { sendCustomerPushNotification } from "./customer-push";

export type AdminNotificationEvent = {
  customerId: string | null;
  type: string;
  title: string;
  message: string;
  href?: string;
  metadata?: Prisma.InputJsonObject;
};

export async function createAdminNotification(transaction: Prisma.TransactionClient, event: AdminNotificationEvent) {
  const notification = await transaction.adminNotification.create({
    data: {
      ...event,
      href: event.href ?? null,
    },
  });
  if (event.customerId) await sendCustomerPushNotification(event.customerId, event.title, event.message, event.href);
  return notification;
}
