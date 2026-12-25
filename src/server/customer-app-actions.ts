"use server";

import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";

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
  if (!subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) throw new Error("Invalid push subscription.");

  await prisma.pushSubscription.upsert({
    where: { userId_endpoint: { userId: client.id, endpoint: subscription.endpoint } },
    create: { userId: client.id, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, userAgent: userAgent?.slice(0, 500) || null },
    update: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, userAgent: userAgent?.slice(0, 500) || null },
  });
}

export async function removeCustomerPushSubscription(endpoint: string) {
  const client = await getVipClient();
  if (!client) return;
  await prisma.pushSubscription.deleteMany({ where: { userId: client.id, endpoint } });
}