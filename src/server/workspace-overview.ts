import "server-only";

import { MembershipStatus, UserRole } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

export async function getWorkspaceOverview() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");
  const now = new Date();
  const [customers, activeMemberships, rooms, copyTraders, notifications, recentRooms, recentUsers] = await Promise.all([
    prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
    prisma.membership.count({ where: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now }, user: { isActive: true, role: UserRole.CUSTOMER } } }),
    prisma.room.count(),
    prisma.copyTradingAccount.count(),
    prisma.adminNotification.findMany({
      take: 4,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        type: true,
        title: true,
        message: true,
        href: true,
        createdAt: true,
        readAt: true,
        customer: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.room.findMany({
      take: 3,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        slug: true,
        name: true,
        coverImage: true,
        isPublished: true,
        createdAt: true,
        _count: { select: { accesses: { where: { user: { isActive: true, role: UserRole.CUSTOMER, memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } } } } },
      },
    }),
    prisma.user.findMany({
      where: { role: UserRole.CUSTOMER },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        profileImage: true,
        createdAt: true,
        isActive: true,
        memberships: { where: { status: MembershipStatus.ACTIVE, startsAt: { lte: now }, expiresAt: { gt: now } }, select: { id: true }, take: 1 },
      },
    }),
  ]);
  return {
    adminName: admin.username,
    summary: { customers, activeMemberships, rooms, copyTraders },
    notifications: notifications.map((notification) => ({
      id: notification.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      href: notification.href ?? "/dashboard/notifications",
      customerName: notification.customer ? `${notification.customer.firstName} ${notification.customer.lastName}`.trim() : null,
      createdAt: notification.createdAt.toISOString(),
      isUnread: notification.readAt === null,
    })),
    rooms: recentRooms.map(({ _count, ...room }) => ({
      ...room,
      createdAt: room.createdAt.toISOString(),
      members: _count.accesses,
    })),
    recentUsers: recentUsers.map((user) => ({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      profileImage: user.profileImage,
      isActive: user.isActive,
      hasActiveMembership: user.memberships.length > 0,
      createdAt: user.createdAt.toISOString(),
    })),
  };
}