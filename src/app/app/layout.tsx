import { redirect } from "next/navigation";
import CustomerAppShell from "../../components/CustomerAppShell";
import { LocaleProvider } from "../../components/LocaleProvider";
import { getVipClient } from "../../server/vip-auth";

export default async function CustomerAppLayout({ children }: { children: React.ReactNode }) {
  const client = await getVipClient();
  if (!client) redirect("/vip/login");
  return <LocaleProvider initialLocale="fr"><CustomerAppShell client={client} supportEmail="" whatsappNumber="" notifications={[]} unreadNotificationCount={0}>{children}</CustomerAppShell></LocaleProvider>;
}