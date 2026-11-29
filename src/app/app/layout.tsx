import { redirect } from "next/navigation";
import CustomerAppShell from "../../components/CustomerAppShell";
import { LocaleProvider } from "../../components/LocaleProvider";
import { getCustomerAppShellData } from "../../server/platform-queries";
import { getVipClient } from "../../server/vip-auth";
import { maintainVipMemberships } from "../../server/vip-data";

export default async function CustomerAppLayout({ children }: { children: React.ReactNode }) {
  const client = await getVipClient();
  if (!client) redirect("/vip/login");
  await maintainVipMemberships();
  const shellData = await getCustomerAppShellData(client.id);
  return <LocaleProvider initialLocale="fr"><CustomerAppShell client={client} {...shellData}>{children}</CustomerAppShell></LocaleProvider>;
}