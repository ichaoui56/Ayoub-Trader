"use server";

import { revalidatePath } from "next/cache";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

export async function getAdminNotificationFeed() {
  const admin = await getActiveAdmin();
  if (!admin) return null;

  const [records, unreadCount] = await Promise.all([
    prisma.adminNotification.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: { customer: { select: { firstName: true, lastName: true, username: true } } },
    }),
    prisma.adminNotification.count({ where: { readAt: null } }),
  ]);

  return {
    unreadCount,
    notifications: records.map((record) => ({
      id: record.id,
      type: record.type,
      title: record.title,
      message: record.message,
      href: record.href ?? "/dashboard/notifications",
      customerName: record.customer ? `${record.customer.firstName} ${record.customer.lastName}`.trim() : null,
      username: record.customer?.username ?? null,
      createdAt: record.createdAt.toISOString(),
      readAt: record.readAt?.toISOString() ?? null,
    })),
  };
}

export async function markAdminNotificationRead(id: string) {
  if (!await getActiveAdmin()) return false;
  await prisma.adminNotification.updateMany({ where: { id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/dashboard/notifications");
  return true;
}

export async function markAdminNotificationReadFromForm(formData: FormData) {
  const id = formData.get("id");
  if (typeof id !== "string" || !id || !await getActiveAdmin()) return;
  await prisma.adminNotification.updateMany({ where: { id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/dashboard/notifications");
}

export async function markAllAdminNotificationsRead() {
  if (!await getActiveAdmin()) return false;
  await prisma.adminNotification.updateMany({ where: { readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/dashboard/notifications");
  return true;
}

export async function markAllAdminNotificationsReadFromForm() {
  await markAllAdminNotificationsRead();
}
