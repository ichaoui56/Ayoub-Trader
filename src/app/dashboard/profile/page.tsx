import { getActiveAdmin } from "../../../server/dashboard-auth";
import { AdminProfilePage } from "../../../components/PlatformAdminPages";
import { prisma } from "../../../server/prisma";
import { UserRole } from "@prisma/client";

export default async function AdminProfileRoute() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");
  const [totalUsers, totalSessions] = await Promise.all([
    prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
    prisma.coachingSession.count(),
  ]);
  return <AdminProfilePage admin={{ username: admin.username, email: admin.email, firstName: admin.firstName, lastName: admin.lastName, profileImage: admin.profileImage, isActive: admin.isActive, createdAt: admin.createdAt.toISOString(), role: admin.role }} stats={{ totalUsers, totalSessions }} />;
}