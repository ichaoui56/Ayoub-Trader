import "server-only";

import { MembershipStatus, Prisma, UserRole } from "@prisma/client";
import { notFound } from "next/navigation";
import { getActiveAdmin } from "./dashboard-auth";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";

async function requireAdmin() {
  if (!(await getActiveAdmin())) throw new Error("An active administrator is required.");
}

function displayName(user: { firstName: string; lastName: string }) {
  return `${user.firstName} ${user.lastName}`.trim();
}

function attachmentName(url: string) {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").at(-1) || "room-attachment");
  } catch {
    return "room-attachment";
  }
}

function pageNumber(input?: number) {
  return Number.isSafeInteger(input) ? Math.max(1, Math.min(1_000_000, input as number)) : 1;
}

export type PlatformCustomerFilters = {
  q?: string;
  status?: string;
  privateRooms?: string;
  membership?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export async function getPlatformUsers(filters: PlatformCustomerFilters = {}) {
  await requireAdmin();
  const now = new Date();
  const query = filters.q?.trim().slice(0, 100) ?? "";
  const pageSize = [12, 24, 48].includes(filters.pageSize ?? 12) ? filters.pageSize ?? 12 : 12;
  const page = pageNumber(filters.page);
  const where: Prisma.UserWhereInput = { role: UserRole.CUSTOMER };
  if (query) where.OR = [
    { firstName: { contains: query, mode: "insensitive" } },
    { lastName: { contains: query, mode: "insensitive" } },
    { username: { contains: query, mode: "insensitive" } },
    { email: { contains: query, mode: "insensitive" } },
    { phone: { contains: query, mode: "insensitive" } },
  ];
  if (filters.status === "ACTIVE") where.isActive = true;
  if (filters.status === "INACTIVE" || filters.status === "SUSPENDED") where.isActive = false;
  if (filters.privateRooms === "enabled") where.roomAccesses = { some: { room: { isPublished: true }, user: { isActive: true, memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } } };
  if (filters.privateRooms === "disabled") where.roomAccesses = { none: { room: { isPublished: true }, user: { isActive: true, memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } } };
  if (filters.membership === "ACTIVE") where.memberships = { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } };
  if (filters.membership === "SUSPENDED") where.memberships = { some: { status: MembershipStatus.SUSPENDED } };
  if (filters.membership === "EXPIRED") where.memberships = { some: { status: MembershipStatus.EXPIRED } };
  if (filters.membership === "NONE") where.memberships = { none: {} };

  const [total, activeAccounts, activeRoomMembers] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.count({ where: { role: UserRole.CUSTOMER, isActive: true } }),
    prisma.user.count({ where: { role: UserRole.CUSTOMER, isActive: true, roomAccesses: { some: { room: { isPublished: true }, user: { memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } } } } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount);
  const users = await prisma.user.findMany({
    where,
    orderBy: filters.sort === "oldest" ? { createdAt: "asc" } : filters.sort === "name" ? [{ firstName: "asc" }, { lastName: "asc" }] : { createdAt: "desc" },
    skip: (safePage - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      username: true,
      email: true,
      phone: true,
      profileImage: true,
      firstName: true,
      lastName: true,
      isActive: true,
      createdAt: true,
      memberships: { orderBy: { createdAt: "desc" }, select: { status: true, startsAt: true, expiresAt: true, createdAt: true } },
      roomAccesses: { where: { room: { isPublished: true } }, select: { room: { select: { id: true, slug: true, name: true } } } },
    },
  });
  return {
    items: users.map((user) => {
      const activeMembership = user.memberships.find((membership) => membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now);
      return {
        id: user.id,
        clientId: user.username,
        username: user.username,
        email: user.email,
        phone: user.phone,
        profileImage: user.profileImage,
        firstName: user.firstName,
        lastName: user.lastName,
        name: displayName(user),
        isActive: user.isActive,
        accountStatus: user.isActive ? "ACTIVE" : "INACTIVE",
        emailVerified: true,
        account: { email: user.email, accountStatus: user.isActive ? "ACTIVE" : "INACTIVE", emailVerifiedAt: user.createdAt },
        createdAt: user.createdAt.toISOString(),
        rooms: user.roomAccesses.map(({ room }) => room),
        activeMembership: Boolean(activeMembership),
        memberships: user.memberships.map((membership) => ({ ...membership, startsAt: membership.startsAt.toISOString(), expiresAt: membership.expiresAt.toISOString(), createdAt: membership.createdAt.toISOString() })),
      };
    }),
    stats: { total, activeAccounts, privateRoomMembers: activeRoomMembers },
    pagination: { page: safePage, pageSize, total, pageCount },
  };
}

export async function getPlatformUserDetail(id: string) {
  await requireAdmin();
  const user = await prisma.user.findFirst({
    where: { id, role: UserRole.CUSTOMER },
    include: {
      memberships: { orderBy: [{ createdAt: "desc" }, { expiresAt: "desc" }] },
      roomAccesses: { include: { room: { select: { id: true, slug: true, name: true, description: true, coverImage: true, isPublished: true } } } },
      copyTradingAccount: { select: { id: true, type: true, status: true, brokerName: true, accountLogin: true, serverName: true, submittedAt: true, activatedAt: true, expiresAt: true, reviewedAt: true, verifiedBalance: true } },
    },
  });
  if (!user) notFound();
  const availableRooms = await prisma.room.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, slug: true, isPublished: true } });
  const roomAssignments = user.roomAccesses.map((access) => ({ ...access, revokedAt: null, room: access.room }));
  return {
    ...user,
    clientId: user.username,
    name: displayName(user),
    accountStatus: user.isActive ? "ACTIVE" : "INACTIVE",
    account: { email: user.email, accountStatus: user.isActive ? "ACTIVE" : "INACTIVE", emailVerifiedAt: user.createdAt },
    availableRooms,
    createdAt: user.createdAt.toISOString(),
    memberships: user.memberships.map((membership) => ({ ...membership, brokerOption: "MEMBERSHIP", assignments: roomAssignments, startsAt: membership.startsAt.toISOString(), expiresAt: membership.expiresAt.toISOString(), createdAt: membership.createdAt.toISOString() })),
    roomAccesses: user.roomAccesses.map((access) => ({ ...access, createdAt: access.createdAt.toISOString() })),
    copyTradingAccount: user.copyTradingAccount ? {
      ...user.copyTradingAccount,
      verifiedBalance: user.copyTradingAccount.verifiedBalance ? Number(user.copyTradingAccount.verifiedBalance) : null,
      submittedAt: user.copyTradingAccount.submittedAt.toISOString(),
      activatedAt: user.copyTradingAccount.activatedAt?.toISOString() ?? null,
      expiresAt: user.copyTradingAccount.expiresAt?.toISOString() ?? null,
      reviewedAt: user.copyTradingAccount.reviewedAt?.toISOString() ?? null,
    } : null,
  };
}

export async function getPlatformRooms() {
  await requireAdmin();
  const now = new Date();
  const rooms = await prisma.room.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { accesses: true, posts: true } }, accesses: { where: { user: { isActive: true, memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } }, select: { id: true } } } });
  return rooms.map(({ _count, accesses, ...room }) => ({ ...room, category: "Private", createdAt: room.createdAt.toISOString(), updatedAt: room.updatedAt.toISOString(), membersCount: accesses.length, accessCount: _count.accesses, postCount: _count.posts }));
}

const postPageSize = 30;

export async function getPlatformRoomData(slug: string, pageInput = 1) {
  await requireAdmin();
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(slug)) notFound();
  const page = pageNumber(pageInput);
  const room = await prisma.room.findUnique({
    where: { slug },
    include: {
      _count: { select: { accesses: true, posts: true } },
      accesses: { include: { user: { select: { id: true, username: true, email: true, firstName: true, lastName: true, phone: true, createdAt: true, isActive: true, memberships: { orderBy: [{ expiresAt: "desc" }, { createdAt: "desc" }] } } } } },
      posts: {
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * postPageSize,
        take: postPageSize,
        include: { author: { select: { username: true } }, attachments: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
  if (!room) notFound();
  const now = new Date();
  const members = room.accesses.map(({ id, createdAt, user }) => {
    const membership = user.memberships.find((item) => item.status === MembershipStatus.ACTIVE && item.expiresAt > now) ?? user.memberships[0];
    if (!membership) return null;
    return {
      id: user.id,
      assignmentId: id,
      membershipId: membership.id,
      username: user.username,
      clientId: user.username,
      name: displayName(user),
      email: user.email,
      phone: user.phone,
      createdAt: user.createdAt.toISOString(),
      status: user.isActive ? membership.status : "SUSPENDED",
      membershipStatus: user.isActive ? membership.status : "SUSPENDED",
      membershipType: "MEMBERSHIP",
      accessStatus: user.isActive && membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now ? "ACTIVE" : membership.status === MembershipStatus.SUSPENDED || !user.isActive ? "SUSPENDED" : "EXPIRED",
      startsAt: membership.startsAt.toISOString(),
      expiresAt: membership.expiresAt.toISOString(),
      assignedAt: createdAt.toISOString(),
      isEligible: user.isActive && membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now,
    };
  }).filter((member): member is NonNullable<typeof member> => Boolean(member));
  const eligibleCustomersCount = await prisma.user.count({ where: { role: UserRole.CUSTOMER, isActive: true, roomAccesses: { none: { roomId: room.id } }, memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } } } });
  return {
    id: room.id,
    category: "Private",
    slug: room.slug,
    name: room.name,
    description: room.description,
    coverImage: room.coverImage,
    isPublished: room.isPublished,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    posts: room.posts.map((post) => ({
      ...post,
      title: post.body.replace(/\s+/g, " ").slice(0, 80),
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
      publishedAt: post.createdAt.toISOString(),
      attachments: post.attachments.map((attachment) => ({ ...attachment, filename: attachmentName(attachment.url), createdAt: attachment.createdAt.toISOString() })),
    })),
    postsPage: page,
    postsPageSize: postPageSize,
    postsTotal: room._count.posts,
    members,
    membersCount: room._count.accesses,
    activeMembersCount: members.filter((member) => member.isEligible).length,
    eligibleCustomersCount,
    deletionBlockers: { assignments: room._count.accesses, posts: room._count.posts },
  };
}

export async function getCustomerAppData() {
  const client = await getVipClient();
  if (!client) throw new Error("Sign in required.");
  const now = new Date();
  const user = await prisma.user.findFirst({
      where: { id: client.id, role: UserRole.CUSTOMER, isActive: true },
      include: {
        memberships: { orderBy: [{ createdAt: "desc" }, { expiresAt: "desc" }] },
        copyTradingAccount: {
          select: { type: true, status: true, brokerName: true, submittedAt: true, activatedAt: true, expiresAt: true },
        },
        roomAccesses: {
          where: { room: { isPublished: true }, user: { isActive: true, memberships: { some: { status: MembershipStatus.ACTIVE, startsAt: { lte: now }, expiresAt: { gt: now } } } } },
          include: { room: { select: { id: true, slug: true, name: true, description: true, coverImage: true, createdAt: true, _count: { select: { posts: true } }, posts: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } } } },
        },
      },
    });
  if (!user) throw new Error("An active customer account is required.");
  const accessibleRooms = user.roomAccesses.map(({ room }) => room);
  return {
    client: { ...client, name: displayName(user), firstName: user.firstName, lastName: user.lastName, email: user.email, username: user.username, clientId: user.username, phone: user.phone, profileImage: user.profileImage, coverImage: user.coverImage },
    rooms: accessibleRooms,
    assignedRooms: accessibleRooms,
    memberships: user.memberships.map((membership) => ({ ...membership, startsAt: membership.startsAt.toISOString(), expiresAt: membership.expiresAt.toISOString(), createdAt: membership.createdAt.toISOString(), assignments: [] })),
    copyTradingAccount: user.copyTradingAccount ? {
      ...user.copyTradingAccount,
      submittedAt: user.copyTradingAccount.submittedAt.toISOString(),
      activatedAt: user.copyTradingAccount.activatedAt?.toISOString() ?? null,
      expiresAt: user.copyTradingAccount.expiresAt?.toISOString() ?? null,
    } : null,
  };
}

export async function getCustomerRoomData(slug: string, pageInput = 1) {
  const client = await getVipClient();
  if (!client) notFound();
  const page = pageNumber(pageInput);
  const now = new Date();
  const room = await prisma.room.findFirst({
    where: {
      slug,
      isPublished: true,
      accesses: { some: { userId: client.id, user: { isActive: true, role: UserRole.CUSTOMER, memberships: { some: { status: MembershipStatus.ACTIVE, startsAt: { lte: now }, expiresAt: { gt: now } } } } } },
    },
    include: {
      _count: { select: { posts: true } },
      posts: {
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * postPageSize,
        take: postPageSize,
        include: { author: { select: { username: true } }, attachments: { orderBy: { createdAt: "asc" }, select: { id: true, type: true, url: true, mimeType: true, sizeBytes: true, durationSec: true, createdAt: true } } },
      },
    },
  });
  if (!room) notFound();
  return {
    ...room,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    postsTotal: room._count.posts,
    postsPage: page,
    postsPageSize: postPageSize,
    posts: room.posts.map((post) => ({ ...post, createdAt: post.createdAt.toISOString(), updatedAt: post.updatedAt.toISOString(), attachments: post.attachments.map((attachment) => ({ ...attachment, filename: attachmentName(attachment.url), createdAt: attachment.createdAt.toISOString() })) })),
  };
}