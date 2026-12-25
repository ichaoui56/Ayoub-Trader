import "server-only";

import * as webPush from "web-push";
import { prisma } from "./prisma";

export async function sendCustomerPushNotification(customerId: string, title: string, message: string, href = "/app") {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:contact@ayoubtrader.com";
  if (!publicKey || !privateKey) return;

  webPush.setVapidDetails(subject, publicKey, privateKey);
  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: customerId } });

  await Promise.allSettled(subscriptions.map(async (subscription) => {
    try {
      await webPush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, JSON.stringify({ title, body: message, icon: "/Ayoub-trader-icon.png", badge: "/Ayoub-trader-icon.png", data: { href } }));
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.delete({ where: { id: subscription.id } });
      }
    }
  }));
}
