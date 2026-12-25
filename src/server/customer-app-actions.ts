"use server";

import { z } from "zod";
import { sendCustomerPushNotification } from "./customer-push";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2_000),
  keys: z.object({
    p256dh: z.string().min(20).max(1_000),
    auth: z.string().min(10).max(1_000),
  }),
});

export async function getCustomerNotificationsPage(query: string, offset: number) {
  const client = await getVipClient();
  if (!client) return { notifications: [], nextOffset: 0, hasMore: false };

  const search = query.trim();
  const notifications = await prisma.adminNotification.findMany({
    where: {
      customerId: client.id,
      ...(search ? { OR: [{ title: { contains: search } }, { message: { contains: search } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    skip: offset,
    take: 20,
  });

  return {
    notifications: notifications.map((notification) => {
      const metadata = notification.metadata as { roomSlug?: string } | null;
      return {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        titleFr: null,
        titleAr: null,
        messageFr: null,
        messageAr: null,
        kind: notification.type,
        roomSlug: metadata?.roomSlug ?? null,
        createdAt: notification.createdAt.toISOString(),
        readAt: notification.readAt?.toISOString() ?? null,
      };
    }),
    nextOffset: offset + notifications.length,
    hasMore: notifications.length === 20,
  };
}

export async function markVipNotificationRead(id: string) {
  const client = await getVipClient();
  if (!client) return;
  await prisma.adminNotification.updateMany({
    where: { id, customerId: client.id, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function markAllVipNotificationsRead() {
  const client = await getVipClient();
  if (!client) return;
  await prisma.adminNotification.updateMany({
    where: { customerId: client.id, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function saveCustomerPushSubscription(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent?: string) {
  const client = await getVipClient();
  if (!client) throw new Error("Please sign in again.");
  const parsed = pushSubscriptionSchema.safeParse(subscription);
  if (!parsed.success) throw new Error("Invalid push subscription.");
  const validSubscription = parsed.data;

  await prisma.pushSubscription.upsert({
    where: { userId_endpoint: { userId: client.id, endpoint: validSubscription.endpoint } },
    create: { userId: client.id, endpoint: validSubscription.endpoint, p256dh: validSubscription.keys.p256dh, auth: validSubscription.keys.auth, userAgent: userAgent?.slice(0, 500) || null },
    update: { p256dh: validSubscription.keys.p256dh, auth: validSubscription.keys.auth, userAgent: userAgent?.slice(0, 500) || null },
  });
}

export async function getCustomerPushSubscriptionStatus() {
  const client = await getVipClient();
  if (!client) return { subscribed: false };
  const subscription = await prisma.pushSubscription.findFirst({
    where: { userId: client.id },
    select: { id: true, endpoint: true, updatedAt: true },
  });
  return { subscribed: Boolean(subscription), updatedAt: subscription?.updatedAt.toISOString() ?? null };
}

export async function sendCustomerPushTest() {
  const client = await getVipClient();
  if (!client) return { success: false, message: "Please sign in again." };
  const result = await sendCustomerPushNotification(client.id, "Ayoub Trader test", "Lock-screen push test from Ayoub Trader.", "/app/profile");
  if (!result.configured) return { success: false, message: "Push notifications are not configured on the server." };
  if (!result.subscriptionCount) return { success: false, message: "No push subscription is saved for this account on this device." };
  if (result.delivered > 0) return { success: true, message: `Test delivered to ${result.delivered} device${result.delivered === 1 ? "" : "s"}.` };
  return { success: false, message: result.failed ? "The push service rejected the test. Re-enable notifications and verify iPhone Settings." : "The test could not be delivered." };
}

export async function removeCustomerPushSubscription(endpoint: string) {
  const client = await getVipClient();
  if (!client) return;
  await prisma.pushSubscription.deleteMany({ where: { userId: client.id, endpoint } });
}