import "server-only";

import { MembershipStatus, UserRole } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

export async function getWorkspaceOverview() {
  if (!(await getActiveAdmin())) throw new Error("An active administrator is required.");
  const now = new Date();
  const [customers, activeMemberships, rooms, recentUsers] = await Promise.all([
    prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
    prisma.membership.count({ where: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now }, user: { isActive: true, role: UserRole.CUSTOMER } } }),
    prisma.room.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { accesses: { where: { user: { isActive: true, memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } } } } },
      },
    }),
    prisma.user.findMany({
      where: { role: UserRole.CUSTOMER },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, username: true, email: true, firstName: true, lastName: true, createdAt: true, isActive: true, memberships: { where: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } }, select: { id: true }, take: 1 } },
    }),
  ]);
  return {
    summary: { customers, activeMemberships, rooms: rooms.length, publishedRooms: rooms.filter((room) => room.isPublished).length },
    rooms: rooms.map(({ _count, ...room }) => ({ id: room.id, slug: room.slug, name: room.name, description: room.description, coverImage: room.coverImage, isPublished: room.isPublished, members: _count.accesses })),
    recentUsers: recentUsers.map((user) => ({
      id: user.id,
      username: user.username,
      email: user.email,
      name: `${user.firstName} ${user.lastName}`.trim(),
      isActive: user.isActive,
      hasActiveMembership: user.memberships.length > 0,
      createdAt: user.createdAt.toISOString(),
    })),
  };
}