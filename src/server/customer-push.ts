import "server-only";

import * as webPush from "web-push";
import { prisma } from "./prisma";

export async function sendCustomerPushNotification(customerId: string, title: string, message: string, href = "/app") {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:contact@ayoubtrader.com";
  if (!publicKey || !privateKey) return { configured: false, subscriptionCount: 0, delivered: 0, failed: 0 };

  try {
    webPush.setVapidDetails(subject, publicKey, privateKey);
    const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: customerId } });

    let delivered = 0;
    let failed = 0;
    await Promise.allSettled(subscriptions.map(async (subscription) => {
      try {
        await webPush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        }, JSON.stringify({
          title: title.slice(0, 80),
          body: message.slice(0, 240),
          icon: "/Ayoub-trader-icon.png",
          badge: "/Ayoub-trader-icon.png",
          timestamp: Date.now(),
          tag: `ayoub-${customerId}-${href}`,
          data: { href: href.startsWith("/") ? href : "/app", notificationId: `${customerId}:${Date.now()}` },
        }));
        delivered += 1;
      } catch (error) {
        const pushError = error as { statusCode?: number; body?: string };
        const statusCode = pushError.statusCode;
        const invalidVapidKey = statusCode === 400 && typeof pushError.body === "string" && pushError.body.includes("VapidPkHashMismatch");
        if (statusCode === 404 || statusCode === 410 || invalidVapidKey) {
          await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } }).catch(() => undefined);
          return;
        }
        failed += 1;
        if (statusCode !== 404 && statusCode !== 410 && statusCode !== 400) console.error("[push] Delivery failed", { statusCode: statusCode ?? null });
      }
    }));
    return { configured: true, subscriptionCount: subscriptions.length, delivered, failed };
  } catch (error) {
    console.error("[push] Push service unavailable", { statusCode: (error as { statusCode?: number }).statusCode ?? null });
    return { configured: true, subscriptionCount: 0, delivered: 0, failed: 1 };
  }
}
