import { redirect } from "next/navigation";
import CustomerAppShell from "../../components/CustomerAppShell";
import { LocaleProvider } from "../../components/LocaleProvider";
import { getVipClient } from "../../server/vip-auth";
import { prisma } from "../../server/prisma";

export default async function CustomerAppLayout({ children }: { children: React.ReactNode }) {
  const client = await getVipClient();
  if (!client) redirect("/vip/login");
  const [notifications, unreadNotificationCount] = await Promise.all([
    prisma.adminNotification.findMany({ where: { customerId: client.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.adminNotification.count({ where: { customerId: client.id, readAt: null } }),
  ]);
  const notificationItems = notifications.map((notification) => {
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
  });
  return <LocaleProvider initialLocale="fr"><CustomerAppShell client={client} supportEmail="" whatsappNumber="" notifications={notificationItems} unreadNotificationCount={unreadNotificationCount}>{children}</CustomerAppShell></LocaleProvider>;
}