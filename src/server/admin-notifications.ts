import "server-only";

import type { Prisma } from "@prisma/client";

export type AdminNotificationEvent = {
  customerId: string;
  type: string;
  title: string;
  message: string;
  href?: string;
  metadata?: Prisma.InputJsonObject;
};

export async function createAdminNotification(transaction: Prisma.TransactionClient, event: AdminNotificationEvent) {
  return transaction.adminNotification.create({
    data: {
      ...event,
      href: event.href ?? null,
    },
  });
}
