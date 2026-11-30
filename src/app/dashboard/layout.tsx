import { redirect } from "next/navigation";
import AdminShell from "../../components/AdminShell";
import { getActiveAdmin } from "../../server/dashboard-auth";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const admin = await getActiveAdmin();
  if (!admin) redirect("/vip/login");
  return <AdminShell username={admin.username}>{children}</AdminShell>;
}