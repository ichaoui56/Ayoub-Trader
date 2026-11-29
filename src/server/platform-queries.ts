import "server-only";

import { FinancialTransactionType, VipMembershipStatus } from "@prisma/client";
import { notFound } from "next/navigation";
import { getActiveAdmin } from "./dashboard-auth";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";
import { getVipPublicSettings } from "./vip-data";

async function requirePlatformAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");
  return admin;
}

export type PlatformCustomerFilters = {
  q?: string;
  status?: string;
  privateRooms?: string;
  copyTrading?: string;
  membership?: string;
  meetings?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export async function getPlatformUsers(filters: PlatformCustomerFilters = {}) {
  await requirePlatformAdmin();
  const query = filters.q?.trim();
  const pageSize = [10, 20, 50, 100].includes(filters.pageSize ?? 20) ? (filters.pageSize ?? 20) : 20;
  const page = Math.max(1, filters.page ?? 1);
  const now = new Date();

  const where: import("@prisma/client").Prisma.TradingCustomerWhereInput = {};
  if (query) where.OR = [
    { name: { contains: query, mode: "insensitive" } },
    { clientId: { contains: query, mode: "insensitive" } },
    { phone: { contains: query, mode: "insensitive" } },
    { email: { contains: query, mode: "insensitive" } },
    { account: { is: { email: { contains: query, mode: "insensitive" } } } },
  ];
  if (["ACTIVE", "INACTIVE", "SUSPENDED"].includes(filters.status ?? "")) {
    where.account = { is: { accountStatus: filters.status as "ACTIVE" | "INACTIVE" | "SUSPENDED" } };
  }
  if (filters.privateRooms === "enabled") where.memberships = { some: { status: "ACTIVE", expiresAt: { gt: now } } };
  if (filters.privateRooms === "disabled") where.memberships = { none: { status: "ACTIVE", expiresAt: { gt: now } } };
  if (filters.membership && filters.membership !== "all") {
    if (filters.membership === "OTHER") {
      where.memberships = { none: { application: { brokerOption: { in: ["OUR_BROKER", "OWN_BROKER"] } } } };
    } else if (filters.membership === "PRO") {
      where.memberships = { some: { brokerOption: "OUR_BROKER" } };
    } else if (filters.membership === "STANDARD") {
      where.memberships = { some: { assignments: { some: { room: { category: "Standard" } } } } };
    } else if (filters.membership === "VIP") {
      where.memberships = { some: { assignments: { some: { room: { category: "VIP" } } } } };
    }
  }
  if (filters.copyTrading === "active") where.copyTradingApplications = { some: { status: "ACTIVE" } };
  if (filters.copyTrading === "inactive") where.copyTradingApplications = { none: { status: "ACTIVE" } };
  if (filters.meetings === "upcoming") where.coachingBookings = { some: { sessions: { some: { status: "SCHEDULED", date: { gte: now } } } } };
  if (filters.meetings === "completed") where.coachingBookings = { some: { sessions: { some: { status: "COMPLETED" } } } };
  if (filters.meetings === "none") where.coachingBookings = { none: {} };

  const orderBy: import("@prisma/client").Prisma.TradingCustomerOrderByWithRelationInput =
    filters.sort === "oldest" || filters.sort === "oldest_registration"
      ? { createdAt: "asc" }
      : filters.sort === "name"
        ? { name: "asc" }
        : { createdAt: "desc" };

  const [customers, total, activeAccounts, privateRoomMembers, copyTradingAccounts, upcomingMeetings] = await Promise.all([
    prisma.tradingCustomer.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    select: {
      id: true, clientId: true, name: true, phone: true, email: true, createdAt: true,
      account: { select: { email: true, emailVerifiedAt: true, accountStatus: true } },
      copyTradingApplications: { select: { status: true, activatedAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      coachingBookings: { select: { sessions: { select: { date: true, status: true, startMinute: true, durationMinutes: true }, orderBy: { date: "asc" }, take: 100 } } },
      memberships: {
        orderBy: { createdAt: "desc" }, take: 1,
        include: { assignments: { where: { revokedAt: null }, include: { room: { select: { id: true, slug: true, name: true } } } } },
      },
    },
    }),
    prisma.tradingCustomer.count({ where }),
    prisma.tradingCustomer.count({ where: { account: { is: { accountStatus: "ACTIVE" } } } }),
    prisma.tradingCustomer.count({ where: { memberships: { some: { status: "ACTIVE", expiresAt: { gt: now } } } } }),
    prisma.tradingCustomer.count({ where: { copyTradingApplications: { some: { status: "ACTIVE" } } } }),
    prisma.coachingSession.count({ where: { status: "SCHEDULED", date: { gte: now } } }),
  ]);

  const items = customers.map((customer) => ({
    ...customer,
    email: customer.account?.email ?? customer.email,
    createdAt: customer.createdAt.toISOString(),
    rooms: customer.memberships.flatMap((membership) => membership.assignments.map(({ room }) => room)),
    activeMembership: customer.memberships.some((membership) => membership.status === VipMembershipStatus.ACTIVE && membership.expiresAt > new Date()),
    accountStatus: customer.account?.accountStatus ?? "INACTIVE",
    copyTradingStatus: customer.copyTradingApplications[0]?.status ?? null,
    upcomingMeeting: customer.coachingBookings.flatMap((booking) => booking.sessions).filter((session) => session.status === "SCHEDULED" && session.date >= now).sort((a, b) => a.date.getTime() - b.date.getTime())[0]?.date.toISOString() ?? null,
    emailVerified: Boolean(customer.account?.emailVerifiedAt),
  }));
  return {
    items,
    stats: { total, activeAccounts, privateRoomMembers, copyTradingAccounts, upcomingMeetings },
    pagination: { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export async function getPlatformUserDetail(id: string) {
  await requirePlatformAdmin();
  const customer = await prisma.tradingCustomer.findUnique({
    where: { id },
    include: {
      account: { select: { email: true, emailVerifiedAt: true, accountStatus: true, createdAt: true } },
      memberships: {
        orderBy: { createdAt: "desc" },
        include: { application: { select: { status: true, brokerOption: true, createdAt: true } }, copyTradingApplication: { select: { id: true, status: true, createdAt: true } }, assignments: { include: { room: { select: { id: true, name: true, slug: true } } } } },
      },
      payments: { orderBy: { createdAt: "desc" }, take: 100 },
      financialTransactions: { orderBy: { createdAt: "desc" }, take: 100, include: { room: { select: { name: true } } } },
      copyTradingApplications: { orderBy: { createdAt: "desc" }, take: 50 },
      coachingBookings: { orderBy: { createdAt: "desc" }, take: 50, include: { sessions: { orderBy: { date: "asc" }, take: 100 } } },
    },
  });
  if (!customer) notFound();
  return {
    ...customer,
    email: customer.account?.email ?? customer.email,
    createdAt: customer.createdAt.toISOString(),
    memberships: customer.memberships.map((membership) => ({ ...membership, application: membership.application ?? { status: "VIP_ACTIVE" as const, brokerOption: "COPY_TRADING" as const, createdAt: membership.copyTradingApplication?.createdAt ?? membership.createdAt }, startsAt: membership.startsAt.toISOString(), expiresAt: membership.expiresAt.toISOString(), createdAt: membership.createdAt.toISOString() })),
    payments: customer.payments.map((payment) => ({ ...payment, amount: Number(payment.amount), createdAt: payment.createdAt.toISOString() })),
    financialTransactions: customer.financialTransactions.map((transaction) => ({ ...transaction, amount: Number(transaction.amount), createdAt: transaction.createdAt.toISOString() })),
    copyTradingApplications: customer.copyTradingApplications.map((application) => ({ ...application, accountBalance: Number(application.accountBalance), createdAt: application.createdAt.toISOString() })),
    coachingBookings: customer.coachingBookings.map((booking) => ({ ...booking, startDate: booking.startDate.toISOString().slice(0, 10), endDate: booking.endDate.toISOString().slice(0, 10), createdAt: booking.createdAt.toISOString(), sessions: booking.sessions.map((session) => ({ ...session, date: session.date.toISOString().slice(0, 10) })) })),
  };
}

export async function getPlatformRoomData(slug: string) {
  await requirePlatformAdmin();
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(slug)) notFound();
  const now = new Date();
  const room = await prisma.vipRoom.findUnique({
    where: { slug },
    include: {
      _count: { select: { assignments: true, transactions: true, posts: true } },
      assignments: {
        where: { revokedAt: null },
        orderBy: { assignedAt: "desc" },
        take: 8,
        include: { customer: { select: { id: true, clientId: true, name: true, phone: true, email: true, createdAt: true, account: { select: { email: true } } } }, membership: { select: { id: true, status: true, startsAt: true, expiresAt: true } } },
      },
      transactions: { where: { type: FinancialTransactionType.PROFIT, status: "COMPLETED" }, orderBy: { createdAt: "asc" }, take: 5000, include: { customer: { select: { name: true } } } },
      posts: {
        where: { publishedAt: { not: null } },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
        take: 100,
        include: {
          author: { select: { username: true } },
          attachments: { select: { id: true, filename: true, mimeType: true, createdAt: true } },
        },
      },
    },
  });
  if (!room) notFound();
  const [membersCount, activeMembersCount, eligibleCustomersCount] = await Promise.all([
    prisma.vipRoomAssignment.count({ where: { roomId: room.id, revokedAt: null } }),
    prisma.vipRoomAssignment.count({ where: { roomId: room.id, revokedAt: null, membership: { is: { status: VipMembershipStatus.ACTIVE, expiresAt: { gt: now } } } } }),
    prisma.tradingCustomer.count({
      where: {
        roomAssignments: { none: { roomId: room.id, revokedAt: null } },
        memberships: { some: { status: VipMembershipStatus.ACTIVE, expiresAt: { gt: now }, assignments: { none: { roomId: room.id, revokedAt: null } } } },
      },
    }),
  ]);
  const { _count, posts, ...roomData } = room;
  return {
    ...roomData,
    updatedAt: room.updatedAt.toISOString(),
    posts: posts.map((post) => ({
      ...post,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
      publishedAt: post.publishedAt?.toISOString() ?? null,
      attachments: post.attachments.map((attachment) => ({ ...attachment, createdAt: attachment.createdAt.toISOString() })),
    })),
    createdAt: room.createdAt.toISOString(),
    members: room.assignments.map((assignment) => ({
      id: assignment.customer.id,
      assignmentId: assignment.id,
      membershipId: assignment.membership.id,
      clientId: assignment.customer.clientId,
      name: assignment.customer.name,
      email: assignment.customer.account?.email ?? assignment.customer.email,
      phone: assignment.customer.phone,
      createdAt: assignment.customer.createdAt.toISOString(),
      status: assignment.membership.status,
      expiresAt: assignment.membership.expiresAt.toISOString(),
      assignedAt: assignment.assignedAt.toISOString(),
      isEligible: assignment.membership.status === VipMembershipStatus.ACTIVE && assignment.membership.expiresAt > now,
    })),
    membersCount,
    activeMembersCount,
    transactions: room.transactions.map((transaction) => ({ ...transaction, amount: Number(transaction.amount), createdAt: transaction.createdAt.toISOString() })),
    eligibleCustomersCount,
    deletionBlockers: _count,
  };
}

export async function getPlatformRooms() {
  await requirePlatformAdmin();
  const now = new Date();
  const rooms = await prisma.vipRoom.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          assignments: { where: { revokedAt: null, membership: { status: "ACTIVE", expiresAt: { gt: now } } } },
        },
      },
    },
  });
  return rooms.map(({ _count, ...room }) => ({
    ...room,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    membersCount: _count.assignments,
  }));
}

export async function getFinancialLedger(typeInput?: string) {
  await requirePlatformAdmin();
  const type = typeInput && Object.values(FinancialTransactionType).includes(typeInput as FinancialTransactionType)
    ? typeInput as FinancialTransactionType
    : undefined;
  const [transactions, customers] = await Promise.all([
    prisma.financialTransaction.findMany({
      where: type ? { type } : undefined,
      orderBy: { createdAt: "desc" }, take: 2000,
      include: { customer: { select: { id: true, name: true, email: true } }, room: { select: { name: true, slug: true } }, createdBy: { select: { username: true } }, reviewedBy: { select: { username: true } } },
    }),
    prisma.tradingCustomer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true, account: { select: { email: true } } } }),
  ]);
  const activeApplications = await prisma.copyTradingApplication.findMany({
    where: { status: "ACTIVE" }, orderBy: { createdAt: "desc" }, take: 500,
    include: { customer: { select: { id: true, name: true } } },
  });
  return {
    customers: customers.map(({ account, ...customer }) => ({ ...customer, email: account?.email ?? customer.email })),
    transactions: transactions.map((transaction) => ({ ...transaction, amount: Number(transaction.amount), createdAt: transaction.createdAt.toISOString(), updatedAt: transaction.updatedAt.toISOString() })),
    activeApplications: activeApplications.map((application) => ({ id: application.id, brokerName: application.brokerName, customerId: application.customerId, customerName: application.customer.name, createdAt: application.createdAt.toISOString() })),
  };
}

export async function getPlatformCoachingSchedule() {
  await requirePlatformAdmin();
  const bookings = await prisma.coachingBooking.findMany({
    orderBy: { startDate: "asc" }, take: 500,
    include: { customer: { select: { id: true, name: true, email: true, phone: true, account: { select: { email: true } } } }, sessions: { orderBy: { date: "asc" }, take: 100 } },
  });
  return bookings.map((booking) => ({
    id: booking.id,
    customerId: booking.customerId,
    customer: booking.customer.name,
    email: booking.customer.account?.email ?? booking.customer.email,
    phone: booking.customer.phone,
    package: booking.package,
    status: booking.status,
    startDate: booking.startDate.toISOString().slice(0, 10),
    endDate: booking.endDate.toISOString().slice(0, 10),
    sessions: booking.sessions.map((session) => ({ id: session.id, date: session.date.toISOString().slice(0, 10), startMinute: session.startMinute, durationMinutes: session.durationMinutes, status: session.status })),
  }));
}

export async function getCustomerAppShellData(customerId: string) {
  const [settings, notifications, unreadNotificationCount] = await Promise.all([
    getVipPublicSettings(),
    prisma.vipNotification.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, title: true, message: true, titleFr: true, titleAr: true, messageFr: true, messageAr: true, kind: true, roomSlug: true, createdAt: true, readAt: true },
    }),
    prisma.vipNotification.count({ where: { customerId, readAt: null } }),
  ]);

  return {
    supportEmail: settings.supportEmail,
    whatsappNumber: settings.whatsappNumber,
    unreadNotificationCount,
    notifications: notifications.map((notification) => ({
      ...notification,
      createdAt: notification.createdAt.toISOString(),
      readAt: notification.readAt?.toISOString() ?? null,
    })),
  };
}

export async function getCustomerAppData() {
  const client = await getVipClient();
  if (!client) throw new Error("Sign in required.");
  const [memberships, transactions, bookings, notifications, rooms, applications, assignedRooms, copyTradingApplications, copyTradingEntitlements, settings, roomReadStates] = await Promise.all([
    prisma.vipMembership.findMany({
      where: { customerId: client.id }, orderBy: { createdAt: "desc" },
      include: { assignments: { where: { revokedAt: null }, include: { room: { select: { id: true, slug: true, name: true, description: true, coverImage: true } } } } },
    }),
    prisma.financialTransaction.findMany({ where: { customerId: client.id }, orderBy: { createdAt: "desc" }, take: 50, include: { room: { select: { name: true } } } }),
    prisma.coachingBooking.findMany({ where: { customerId: client.id }, orderBy: { createdAt: "desc" }, take: 30, include: { sessions: { orderBy: { date: "asc" }, take: 100 } } }),
    prisma.vipNotification.findMany({ where: { customerId: client.id }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.vipRoom.findMany({ where: { isPublished: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true, category: true, description: true, coverImage: true, _count: { select: { posts: { where: { publishedAt: { not: null } } } } } } }),
    prisma.privateRoomRequest.findMany({ where: { customerId: client.id }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, status: true, brokerOption: true, createdAt: true, proofReportedAt: true, adminFeedback: true, payments: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, amount: true, currency: true } } } }),
    prisma.vipRoomAssignment.findMany({ where: { customerId: client.id, revokedAt: null, room: { isPublished: true }, membership: { status: "ACTIVE", expiresAt: { gt: new Date() } } }, include: { room: { include: { posts: { where: { publishedAt: { not: null } }, orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }], take: 30, include: { attachments: { select: { id: true, filename: true, mimeType: true } } } } } } } }),
    prisma.copyTradingApplication.findMany({ where: { customerId: client.id }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, brokerName: true, tradingPlatform: true, accountLogin: true, tradingServer: true, serverName: true, registrationType: true, status: true, reviewedAt: true, authorizedAt: true, approvedAt: true, rejectedAt: true, rejectionReason: true, activatedAt: true, submittedAt: true, createdAt: true } }),
    prisma.copyTradingRoomEntitlement.findMany({ where: { customerId: client.id, revokedAt: null, application: { status: { in: ["APPROVED", "ACTIVE", "AUTHORIZED"] } } }, include: { room: { include: { posts: { where: { publishedAt: { not: null } }, orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }], take: 30, include: { attachments: { select: { id: true, filename: true, mimeType: true } } } } } } } }),
    getVipPublicSettings(),
    prisma.vipRoomReadState.findMany({ where: { customerId: client.id }, select: { roomId: true, lastReadAt: true } }),
  ]);
  const roomReadAtById = new Map(roomReadStates.map(({ roomId, lastReadAt }) => [roomId, lastReadAt]));
  const now = new Date();
  const activeCopyTradingApplicationIds = new Set(copyTradingApplications.filter(({ status }) => ["APPROVED", "ACTIVE", "AUTHORIZED"].includes(status)).map(({ id }) => id));
  const copyTradingMembershipRoomIds = memberships
    .filter((membership) => membership.copyTradingApplicationId && activeCopyTradingApplicationIds.has(membership.copyTradingApplicationId) && membership.status === "ACTIVE" && membership.expiresAt > now)
    .flatMap((membership) => membership.assignments.map(({ roomId }) => roomId));
  const entitlementRooms = copyTradingEntitlements.map((entitlement) => ({ room: entitlement.room }));
  const mergedAssignedRooms = [...assignedRooms, ...entitlementRooms.filter(({ room }) => !assignedRooms.some((assignment) => assignment.room.id === room.id))];
  const assignedRoomIds = [...new Set(mergedAssignedRooms.map(({ room }) => room.id))];
  const unreadRoomCounts = await Promise.all(assignedRoomIds.map((roomId) => prisma.vipRoomPost.count({
    where: { roomId, publishedAt: roomReadAtById.has(roomId) ? { gt: roomReadAtById.get(roomId)! } : { not: null } },
  })));
  const unreadCountByRoomId = new Map(assignedRoomIds.map((roomId, index) => [roomId, unreadRoomCounts[index]]));
  return {
    client,
    memberships: memberships.map((membership) => ({ ...membership, startsAt: membership.startsAt.toISOString(), expiresAt: membership.expiresAt.toISOString(), assignments: membership.assignments.map((assignment) => ({ ...assignment, room: assignment.room })) })),
    transactions: transactions.map((transaction) => ({ ...transaction, amount: Number(transaction.amount), createdAt: transaction.createdAt.toISOString() })),
    bookings: bookings.map((booking) => ({ ...booking, priceDh: Number(booking.priceDh), startDate: booking.startDate.toISOString().slice(0, 10), endDate: booking.endDate.toISOString().slice(0, 10), sessions: booking.sessions.map((session) => ({ ...session, date: session.date.toISOString().slice(0, 10) })) })),
    notifications: notifications.map((notification) => ({ ...notification, createdAt: notification.createdAt.toISOString() })),
    rooms,
    applications: applications.map((application) => ({ ...application, createdAt: application.createdAt.toISOString(), proofReportedAt: application.proofReportedAt?.toISOString() ?? null, payments: application.payments.map((payment) => ({ ...payment, amount: Number(payment.amount) })) })),
    assignedRooms: mergedAssignedRooms.map(({ room }) => ({ ...room, unreadCount: unreadCountByRoomId.get(room.id) ?? 0, lastReadAt: roomReadAtById.get(room.id)?.toISOString() ?? null, createdAt: room.createdAt.toISOString(), updatedAt: room.updatedAt.toISOString(), posts: room.posts.map((post) => ({ ...post, createdAt: post.createdAt.toISOString(), updatedAt: post.updatedAt.toISOString(), publishedAt: post.publishedAt?.toISOString() ?? null })) })),
    copyTradingApplications: copyTradingApplications.map((application) => ({ ...application, reviewedAt: application.reviewedAt?.toISOString() ?? null, approvedAt: application.approvedAt?.toISOString() ?? null, rejectedAt: application.rejectedAt?.toISOString() ?? null, authorizedAt: application.authorizedAt?.toISOString() ?? null, activatedAt: application.activatedAt?.toISOString() ?? null, submittedAt: application.submittedAt.toISOString(), createdAt: application.createdAt.toISOString() })),
    copyTradingFreeRoomIds: [...new Set([...copyTradingEntitlements.map((entitlement) => entitlement.roomId), ...copyTradingMembershipRoomIds])],
    settings,
  };
}