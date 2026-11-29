"use server";

import { Prisma, VipBrokerOption, VipMembershipStatus, VipNotificationKind, VipRoomPostKind } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

export type PlatformRoomActionState = { success: boolean; message: string; slug?: string };

const emptyState: PlatformRoomActionState = { success: false, message: "" };

function value(formData: FormData, key: string, label: string, maxLength: number, optional = false) {
  const raw = formData.get(key);
  if (typeof raw !== "string") throw new Error(`${label} is required.`);
  const cleaned = raw.trim();
  if ((!optional && !cleaned) || cleaned.length > maxLength) throw new Error(`${label} is invalid.`);
  return cleaned;
}

function optionalValue(formData: FormData, key: string, maxLength: number) {
  const raw = formData.get(key);
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim();
  if (cleaned.length > maxLength) throw new Error("Notification translations are too long.");
  return cleaned;
}

function actionFailure(error: unknown, fallback: string): PlatformRoomActionState {
  if (error instanceof Error && !(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return { success: false, message: error.message };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { success: false, message: "A room with a similar name already exists." };
  }
  console.error("[platform-rooms] Room management action failed:", error);
  return { success: false, message: fallback };
}

function refreshRoomViews(slug?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/rooms");
  if (slug) revalidatePath(`/dashboard/rooms/${slug}`);
}

async function requirePlatformAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");
  return admin;
}

export type PlatformRoomMemberFilters = {
  roomId: string;
  page: number;
  pageSize: 10 | 20 | 50 | 100;
  search: string;
  status: "all" | "active" | "expired" | "suspended";
  membership: "all" | VipBrokerOption;
  sort: "recent" | "oldest" | "name" | "expiration" | "assigned";
};

export async function getPlatformRoomMembers(filters: PlatformRoomMemberFilters) {
  await requirePlatformAdmin();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(filters.roomId)) throw new Error("This room is invalid.");
  const room = await prisma.vipRoom.findUnique({ where: { id: filters.roomId }, select: { id: true } });
  if (!room) throw new Error("This room no longer exists.");

  const pageSize = [10, 20, 50, 100].includes(filters.pageSize) ? filters.pageSize : 10;
  const page = Math.max(1, Math.min(1_000_000, Math.floor(filters.page) || 1));
  const search = filters.search.trim().slice(0, 100);
  const membershipFilter: Prisma.VipMembershipWhereInput = {};
  if (Object.values(VipBrokerOption).includes(filters.membership as VipBrokerOption) && filters.membership !== "all") {
    membershipFilter.brokerOption = filters.membership as VipBrokerOption;
  }
  const now = new Date();
  const where: Prisma.VipRoomAssignmentWhereInput = { roomId: room.id, revokedAt: null };
  const conditions: Prisma.VipRoomAssignmentWhereInput[] = [];
  if (search) {
    conditions.push({ customer: { is: { OR: [
      { name: { contains: search, mode: "insensitive" } },
      { clientId: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { account: { is: { email: { contains: search, mode: "insensitive" } } } },
    ] } } });
  }
  if (Object.keys(membershipFilter).length) conditions.push({ membership: { is: membershipFilter } });
  if (filters.status === "active") conditions.push({ membership: { is: { status: VipMembershipStatus.ACTIVE, expiresAt: { gt: now } } } });
  if (filters.status === "expired") conditions.push({ OR: [
    { membership: { is: { status: VipMembershipStatus.EXPIRED } } },
    { membership: { is: { status: VipMembershipStatus.ACTIVE, expiresAt: { lte: now } } } },
  ] });
  if (filters.status === "suspended") conditions.push({ membership: { is: { status: VipMembershipStatus.SUSPENDED } } });
  if (conditions.length) where.AND = conditions;

  const orderBy: Prisma.VipRoomAssignmentOrderByWithRelationInput[] = filters.sort === "name"
    ? [{ customer: { name: "asc" } }, { id: "asc" }]
    : filters.sort === "oldest"
      ? [{ membership: { startsAt: "asc" } }, { id: "asc" }]
      : filters.sort === "recent"
        ? [{ membership: { startsAt: "desc" } }, { id: "desc" }]
      : filters.sort === "expiration"
        ? [{ membership: { expiresAt: "asc" } }, { id: "asc" }]
        : [{ assignedAt: "desc" }, { id: "desc" }];
  const eligibleMembershipWhere: Prisma.VipMembershipWhereInput = {
    status: VipMembershipStatus.ACTIVE,
    expiresAt: { gt: now },
    assignments: { none: { roomId: room.id, revokedAt: null } },
    customer: { is: { roomAssignments: { none: { roomId: room.id, revokedAt: null } } } },
  };

  const [total, assignedTotal, activeAccess, expiredMemberships, suspendedMemberships, eligibleCustomers, assignments, membershipTypes] = await Promise.all([
    prisma.vipRoomAssignment.count({ where }),
    prisma.vipRoomAssignment.count({ where: { roomId: room.id, revokedAt: null } }),
    prisma.vipRoomAssignment.count({ where: { roomId: room.id, revokedAt: null, membership: { is: { status: VipMembershipStatus.ACTIVE, expiresAt: { gt: now } } } } }),
    prisma.vipRoomAssignment.count({ where: { roomId: room.id, revokedAt: null, OR: [
      { membership: { is: { status: VipMembershipStatus.EXPIRED } } },
      { membership: { is: { status: VipMembershipStatus.ACTIVE, expiresAt: { lte: now } } } },
    ] } }),
    prisma.vipRoomAssignment.count({ where: { roomId: room.id, revokedAt: null, membership: { is: { status: VipMembershipStatus.SUSPENDED } } } }),
    prisma.tradingCustomer.count({ where: { roomAssignments: { none: { roomId: room.id, revokedAt: null } }, memberships: { some: eligibleMembershipWhere } } }),
    prisma.vipRoomAssignment.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        assignedAt: true,
        customer: { select: { id: true, clientId: true, name: true, email: true, account: { select: { email: true } } } },
        membership: { select: { id: true, status: true, brokerOption: true, startsAt: true, expiresAt: true } },
      },
    }),
    prisma.vipMembership.findMany({ where: { assignments: { some: { roomId: room.id, revokedAt: null } } }, distinct: ["brokerOption"], select: { brokerOption: true } }),
  ]);

  return {
    items: assignments.map(({ id, assignedAt, customer, membership }) => ({
      assignmentId: id,
      customerId: customer.id,
      clientId: customer.clientId,
      name: customer.name,
      email: customer.account?.email ?? customer.email,
      membershipId: membership.id,
      membershipType: membership.brokerOption,
      membershipStatus: membership.status,
      accessStatus: membership.status === VipMembershipStatus.ACTIVE && membership.expiresAt > now ? "ACTIVE" : membership.status === VipMembershipStatus.ACTIVE ? "EXPIRED" : membership.status,
      startsAt: membership.startsAt.toISOString(),
      expiresAt: membership.expiresAt.toISOString(),
      assignedAt: assignedAt.toISOString(),
    })),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    stats: { total: assignedTotal, activeAccess, expiredMemberships, suspendedMemberships, eligibleCustomers },
    membershipTypes: membershipTypes.map(({ brokerOption }) => brokerOption),
  };
}

export async function getPlatformRoomEligibleCustomers(input: { roomId: string; page: number; pageSize: 10 | 20 | 50 | 100; search: string; membership: "all" | VipBrokerOption }) {
  await requirePlatformAdmin();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(input.roomId)) throw new Error("This room is invalid.");
  const room = await prisma.vipRoom.findUnique({ where: { id: input.roomId }, select: { id: true, isPublished: true } });
  if (!room) throw new Error("This room no longer exists.");
  const pageSize = [10, 20, 50, 100].includes(input.pageSize) ? input.pageSize : 10;
  const page = Math.max(1, Math.min(1_000_000, Math.floor(input.page) || 1));
  const search = input.search.trim().slice(0, 100);
  const now = new Date();
  const membershipWhere: Prisma.VipMembershipWhereInput = {
    status: VipMembershipStatus.ACTIVE,
    expiresAt: { gt: now },
    assignments: { none: { roomId: room.id, revokedAt: null } },
    customer: { is: { roomAssignments: { none: { roomId: room.id, revokedAt: null } } } },
    ...(Object.values(VipBrokerOption).includes(input.membership as VipBrokerOption) && input.membership !== "all" ? { brokerOption: input.membership as VipBrokerOption } : {}),
  };
  const where: Prisma.TradingCustomerWhereInput = {
    roomAssignments: { none: { roomId: room.id, revokedAt: null } },
    memberships: { some: membershipWhere },
    ...(search ? { OR: [
      { name: { contains: search, mode: "insensitive" } },
      { clientId: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { account: { is: { email: { contains: search, mode: "insensitive" } } } },
    ] } : {}),
  };
  const [total, customers, membershipTypes] = await Promise.all([
    prisma.tradingCustomer.count({ where }),
    prisma.tradingCustomer.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        clientId: true,
        name: true,
        email: true,
        account: { select: { email: true } },
        memberships: { where: membershipWhere, orderBy: [{ expiresAt: "desc" }, { createdAt: "desc" }], take: 1, select: { id: true, status: true, brokerOption: true, expiresAt: true } },
      },
    }),
    prisma.vipMembership.findMany({ where: membershipWhere, distinct: ["brokerOption"], select: { brokerOption: true } }),
  ]);
  return {
    items: customers.flatMap((customer) => {
      const membership = customer.memberships[0];
      if (!membership) return [];
      return [{
        customerId: customer.id,
        membershipId: membership.id,
        clientId: customer.clientId,
        name: customer.name,
        email: customer.account?.email ?? customer.email,
        membershipType: membership.brokerOption,
        membershipStatus: membership.status,
        expiresAt: membership.expiresAt.toISOString(),
      }];
    }),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    membershipTypes: membershipTypes.map(({ brokerOption }) => brokerOption),
    roomPublished: room.isPublished,
  };
}

export async function createPlatformRoom(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const name = value(formData, "name", "Room name", 80);
    const category = value(formData, "category", "Category", 40);
    const description = value(formData, "description", "Description", 500, true);
    const coverImage = value(formData, "coverImage", "Cover image", 1000, true);
    if (coverImage) {
      try { if (new URL(coverImage).protocol !== "https:") throw new Error(); } catch { throw new Error("Room cover images must use an HTTPS URL."); }
    }
    const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/g, "");
    if (!slug) throw new Error("Use a room name containing at least one letter or number.");
    if (slug === "new") throw new Error("That room name is reserved for a management page. Choose another name.");
    if (await prisma.vipRoom.findUnique({ where: { slug }, select: { id: true } })) {
      throw new Error("A room with that name already exists. Choose a different name.");
    }
    await prisma.$transaction(async (transaction) => {
      const room = await transaction.vipRoom.create({
        data: { slug, name, category, description, coverImage, isPublished: true },
        select: { id: true },
      });
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "PLATFORM_ROOM_CREATED", subjectId: room.id, details: { slug, name, category, coverImage } },
      });
    });
    refreshRoomViews(slug);
    return { success: true, message: `${name} has been created.`, slug };
  } catch (error) {
    return actionFailure(error, "The room could not be created. Check the database connection and try again.");
  }
}

export async function assignPlatformRoomCustomer(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const membershipId = value(formData, "membershipId", "Customer membership", 40);
    const [room, membership] = await Promise.all([
      prisma.vipRoom.findUnique({ where: { id: roomId }, select: { id: true, slug: true, name: true, isPublished: true } }),
      prisma.vipMembership.findUnique({ where: { id: membershipId }, select: { id: true, customerId: true, status: true, expiresAt: true, customer: { select: { name: true } } } }),
    ]);
    if (!room) throw new Error("This room no longer exists.");
    if (!room.isPublished) throw new Error("Publish this room before assigning customers.");
    if (!membership || membership.status !== "ACTIVE" || membership.expiresAt <= new Date()) {
      throw new Error("Only customers with an active, unexpired membership can be assigned.");
    }
    await prisma.$transaction(async (transaction) => {
      const customerAssignment = await transaction.vipRoomAssignment.findFirst({ where: { customerId: membership.customerId, roomId, revokedAt: null } });
      if (customerAssignment) throw new Error("This customer is already assigned to the room.");
      const current = await transaction.vipRoomAssignment.findUnique({ where: { membershipId_roomId: { membershipId, roomId } } });
      if (current && !current.revokedAt) throw new Error("This customer is already assigned to the room.");
      if (current) {
        await transaction.vipRoomAssignment.update({ where: { id: current.id }, data: { revokedAt: null, assignedAt: new Date() } });
      } else {
        await transaction.vipRoomAssignment.create({ data: { customerId: membership.customerId, membershipId, roomId } });
      }
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "PLATFORM_ROOM_CUSTOMER_ASSIGNED", subjectId: membershipId, details: { roomId, customerId: membership.customerId } },
      });
      await transaction.vipNotification.create({
        data: { customerId: membership.customerId, title: "Private room access updated", message: `You have been assigned to ${room.name}.` },
      });
    });
    refreshRoomViews(room.slug);
    return { success: true, message: `${membership.customer.name} was assigned to ${room.name}.` };
  } catch (error) {
    return actionFailure(error, "The customer could not be assigned. Check the database connection and try again.");
  }
}

export async function removePlatformRoomCustomer(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const assignmentId = value(formData, "assignmentId", "Room assignment", 40);
    const assignment = await prisma.vipRoomAssignment.findFirst({
      where: { id: assignmentId, roomId, revokedAt: null },
      select: { id: true, membershipId: true, customerId: true, room: { select: { slug: true } }, customer: { select: { name: true } } },
    });
    if (!assignment) throw new Error("This active room assignment was not found.");
    await prisma.$transaction(async (transaction) => {
      await transaction.vipRoomAssignment.update({ where: { id: assignment.id }, data: { revokedAt: new Date() } });
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "PLATFORM_ROOM_CUSTOMER_REMOVED", subjectId: assignment.membershipId, details: { roomId, customerId: assignment.customerId } },
      });
      await transaction.vipNotification.create({
        data: { customerId: assignment.customerId, title: "Private room access updated", message: "Your access to a private room has been removed." },
      });
    });
    refreshRoomViews(assignment.room.slug);
    return { success: true, message: `${assignment.customer.name} was removed from the room.` };
  } catch (error) {
    return actionFailure(error, "The room assignment could not be removed. Try again.");
  }
}

export async function updatePlatformRoom(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const name = value(formData, "name", "Room name", 80);
    const category = value(formData, "category", "Category", 40);
    const description = value(formData, "description", "Description", 500, true);
    const coverImage = value(formData, "coverImage", "Cover image", 1000, true);
    if (coverImage) {
      try { if (new URL(coverImage).protocol !== "https:") throw new Error(); } catch { throw new Error("Room cover images must use an HTTPS URL."); }
    }
    const isPublished = formData.get("isPublished") === "on";
    const room = await prisma.vipRoom.findUnique({ where: { id: roomId }, select: { id: true, slug: true } });
    if (!room) throw new Error("This room no longer exists.");
    await prisma.$transaction(async (transaction) => {
      await transaction.vipRoom.update({ where: { id: roomId }, data: { name, category, description, coverImage, isPublished } });
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "PLATFORM_ROOM_UPDATED", subjectId: room.id, details: { name, category, description, coverImage, isPublished } },
      });
    });
    refreshRoomViews(room.slug);
    return { success: true, message: "Room details have been updated.", slug: room.slug };
  } catch (error) {
    return actionFailure(error, "The room could not be updated. Check the database connection and try again.");
  }
}

export async function assignPlatformRoomCustomers(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const submittedIds = formData.getAll("membershipIds");
    if (submittedIds.length > 100 || submittedIds.some((entry) => typeof entry !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(entry))) {
      throw new Error("Select no more than 100 valid customers at a time.");
    }
    const membershipIds = [...new Set(submittedIds as string[])];
    if (!membershipIds.length) throw new Error("Select at least one customer to assign.");
    const room = await prisma.vipRoom.findUnique({ where: { id: roomId }, select: { id: true, slug: true, name: true, isPublished: true } });
    if (!room) throw new Error("This room no longer exists.");
    if (!room.isPublished) throw new Error("Publish this room before assigning customers.");
    const memberships = await prisma.vipMembership.findMany({
      where: { id: { in: membershipIds }, status: "ACTIVE", expiresAt: { gt: new Date() } },
      select: { id: true, customerId: true, customer: { select: { name: true } } },
    });
    if (memberships.length !== membershipIds.length || new Set(memberships.map(({ customerId }) => customerId)).size !== memberships.length) {
      throw new Error("One or more selected customers are no longer eligible for assignment.");
    }
    const assignedCustomers = await prisma.vipRoomAssignment.findMany({ where: { roomId, revokedAt: null, customerId: { in: memberships.map(({ customerId }) => customerId) } }, select: { customerId: true } });
    if (assignedCustomers.length) throw new Error("One or more selected customers are already assigned to this room.");
    await prisma.$transaction(async (transaction) => {
      for (const membership of memberships) {
        const previous = await transaction.vipRoomAssignment.findUnique({ where: { membershipId_roomId: { membershipId: membership.id, roomId } } });
        if (previous) {
          await transaction.vipRoomAssignment.update({ where: { id: previous.id }, data: { revokedAt: null, assignedAt: new Date() } });
        } else {
          await transaction.vipRoomAssignment.create({ data: { customerId: membership.customerId, membershipId: membership.id, roomId } });
        }
        await transaction.vipNotification.create({ data: { customerId: membership.customerId, title: "Private room access updated", message: `You have been assigned to ${room.name}.` } });
      }
      await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "PLATFORM_ROOM_CUSTOMERS_ASSIGNED", subjectId: room.id, details: { membershipIds, roomId } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    refreshRoomViews(room.slug);
    return { success: true, message: `${memberships.length} eligible customer${memberships.length === 1 ? "" : "s"} assigned to ${room.name}.` };
  } catch (error) {
    return actionFailure(error, "The selected customers could not be assigned.");
  }
}

export async function removePlatformRoomCustomers(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const submittedIds = formData.getAll("assignmentIds");
    if (!submittedIds.length || submittedIds.length > 100 || submittedIds.some((entry) => typeof entry !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(entry))) {
      throw new Error("Select between one and 100 valid room assignments.");
    }
    const assignmentIds = [...new Set(submittedIds as string[])];
    const assignments = await prisma.vipRoomAssignment.findMany({
      where: { id: { in: assignmentIds }, roomId, revokedAt: null },
      select: { id: true, customerId: true, membershipId: true, customer: { select: { name: true } } },
    });
    if (assignments.length !== assignmentIds.length) throw new Error("One or more selected members are no longer assigned to this room.");
    const room = await prisma.vipRoom.findUnique({ where: { id: roomId }, select: { id: true, slug: true, name: true } });
    if (!room) throw new Error("This room no longer exists.");
    await prisma.$transaction(async (transaction) => {
      const updated = await transaction.vipRoomAssignment.updateMany({ where: { id: { in: assignmentIds }, roomId, revokedAt: null }, data: { revokedAt: new Date() } });
      if (updated.count !== assignmentIds.length) throw new Error("One or more selected members have already been removed.");
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "PLATFORM_ROOM_CUSTOMERS_REMOVED", subjectId: room.id, details: { roomId, assignmentIds, customerIds: assignments.map(({ customerId }) => customerId) } },
      });
      await transaction.vipNotification.createMany({
        data: assignments.map(({ customerId }) => ({ customerId, title: "Private room access updated", message: "Your access to a private room has been removed." })),
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    refreshRoomViews(room.slug);
    return { success: true, message: `${assignments.length} member${assignments.length === 1 ? "" : "s"} removed from ${room.name}. Customer accounts and financial history were not changed.` };
  } catch (error) {
    return actionFailure(error, "The selected room assignments could not be removed.");
  }
}

export async function publishPlatformRoomPost(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const body = formData.get("body");
    const text = typeof body === "string" ? body.trim() : "";
    const frenchNotification = optionalValue(formData, "notificationMessageFr", 20000);
    const arabicNotification = optionalValue(formData, "notificationMessageAr", 20000);
    const requestedKind = formData.get("kind");
    const files = formData.getAll("attachments").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (!text && !files.length) throw new Error("Write a message or add media before publishing.");
    if (text.length > 20000) throw new Error("Messages cannot exceed 20,000 characters.");
    if (files.length > 10) throw new Error("Attach no more than 10 files.");

    const attachments: Array<{ filename: string; mimeType: string; bytes: Uint8Array<ArrayBuffer> }> = [];
    let totalBytes = 0;
    let hasVoice = false;
    let hasImage = false;
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      totalBytes += bytes.byteLength;
      const mimeType = file.type.split(";", 1)[0].trim().toLowerCase();
      const isImage = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mimeType);
      const isVoice = ["audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/wav"].includes(mimeType);
      if (!isImage && !isVoice) throw new Error("Attachments must be images or supported audio files.");
      if (isImage && file.size > 8_000_000) throw new Error("Each image must be 8 MB or smaller.");
      if (isVoice && file.size > 20_000_000) throw new Error("Each voice recording must be 20 MB or smaller.");
      if (isVoice) hasVoice = true;
      if (isImage) hasImage = true;
      attachments.push({ filename: file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "room-media", mimeType, bytes });
    }
    if (totalBytes > 30_000_000) throw new Error("All attachments together must be 30 MB or smaller.");

    let kind: VipRoomPostKind = VipRoomPostKind.TEXT;
    if (hasVoice) kind = text ? VipRoomPostKind.MIXED : VipRoomPostKind.VOICE;
    else if (hasImage) kind = text ? VipRoomPostKind.MIXED : VipRoomPostKind.IMAGE;
    if (requestedKind === "VOICE" && !hasVoice) throw new Error("Record or upload a voice file before publishing.");

    const room = await prisma.vipRoom.findUnique({ where: { id: roomId }, select: { id: true, slug: true, name: true, isPublished: true } });
    if (!room?.isPublished) throw new Error("Publish the room before publishing content.");
    const title = text ? text.slice(0, 80).replace(/\s+/g, " ").trim() : (hasVoice ? "Voice update" : "Image update");
    await prisma.$transaction(async (transaction) => {
      const post = await transaction.vipRoomPost.create({
        data: { roomId, authorId: admin.id, kind, title, body: text, isPinned: false, publishedAt: new Date(), attachments: { create: attachments } },
        select: { id: true },
      });
      await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "PLATFORM_ROOM_POST_PUBLISHED", subjectId: post.id, details: { roomId, kind } } });
      const recipients = await transaction.vipRoomAssignment.findMany({ where: { roomId, revokedAt: null, customer: { is: { roomNotificationsEnabled: true } }, membership: { status: "ACTIVE", expiresAt: { gt: new Date() } } }, select: { customerId: true }, distinct: ["customerId"] });
      const notificationKind = kind === VipRoomPostKind.TEXT ? VipNotificationKind.ROOM_TEXT : kind === VipRoomPostKind.IMAGE ? VipNotificationKind.ROOM_IMAGE : kind === VipRoomPostKind.VOICE ? VipNotificationKind.ROOM_VOICE : VipNotificationKind.ROOM_MIXED;
      const preview = text.replace(/\s+/g, " ").slice(0, 160) || (hasVoice && hasImage ? "Photo and voice message" : hasVoice ? "Voice message" : "Photo");
      const previewFr = text ? (frenchNotification || preview).replace(/\s+/g, " ").slice(0, 160) : hasVoice && hasImage ? "Photo et message vocal" : hasVoice ? "Message vocal" : "Photo";
      const previewAr = text ? (arabicNotification || preview).replace(/\s+/g, " ").slice(0, 160) : hasVoice && hasImage ? "صورة ورسالة صوتية" : hasVoice ? "رسالة صوتية" : "صورة";
      if (recipients.length) await transaction.vipNotification.createMany({ data: recipients.map(({ customerId }) => ({
        customerId,
        title: `New message in ${room.name}`,
        titleFr: `Nouveau message dans ${room.name}`,
        titleAr: `رسالة جديدة في ${room.name}`,
        message: preview,
        messageFr: previewFr,
        messageAr: previewAr,
        kind: notificationKind,
        roomSlug: room.slug,
      })) });
    });
    revalidatePath("/dashboard/rooms");
    revalidatePath(`/dashboard/rooms/${room.slug}`);
    revalidatePath(`/app/rooms/${room.slug}`);
    return { success: true, message: "Conversation update published." };
  } catch (error) {
    return actionFailure(error, "The conversation update could not be published.");
  }
}

export async function getPlatformRoomAttachment(id: string) {
  await requirePlatformAdmin();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new Error("This attachment is unavailable.");
  const attachment = await prisma.vipRoomAttachment.findUnique({
    where: { id },
    select: { bytes: true, filename: true, mimeType: true },
  });
  if (!attachment) throw new Error("This attachment is unavailable.");
  return { bytes: Buffer.from(attachment.bytes).toString("base64"), filename: attachment.filename, mimeType: attachment.mimeType };
}

export async function editPlatformRoomPost(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requirePlatformAdmin();
    const postId = value(formData, "postId", "Post", 40);
    const body = formData.get("body");
    const text = typeof body === "string" ? body.trim() : "";
    if (!text) throw new Error("A text message cannot be empty.");
    if (text.length > 20000) throw new Error("Messages cannot exceed 20,000 characters.");
    const post = await prisma.vipRoomPost.findUnique({ where: { id: postId }, select: { id: true, room: { select: { slug: true } } } });
    if (!post) throw new Error("This post no longer exists.");
    await prisma.vipRoomPost.update({ where: { id: postId }, data: { body: text, title: text.slice(0, 80).replace(/\s+/g, " ").trim() } });
    revalidatePath(`/dashboard/rooms/${post.room.slug}`);
    revalidatePath(`/app/rooms/${post.room.slug}`);
    return { success: true, message: "Message updated." };
  } catch (error) {
    return actionFailure(error, "The message could not be updated.");
  }
}

export async function togglePlatformRoomPostPin(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requirePlatformAdmin();
    const postId = value(formData, "postId", "Post", 40);
    const post = await prisma.vipRoomPost.findUnique({ where: { id: postId }, select: { id: true, isPinned: true, room: { select: { slug: true } } } });
    if (!post) throw new Error("This post no longer exists.");
    await prisma.vipRoomPost.update({ where: { id: postId }, data: { isPinned: !post.isPinned } });
    revalidatePath(`/dashboard/rooms/${post.room.slug}`);
    revalidatePath(`/app/rooms/${post.room.slug}`);
    return { success: true, message: post.isPinned ? "Post unpinned." : "Post pinned." };
  } catch (error) {
    return actionFailure(error, "The post could not be updated.");
  }
}

export async function deletePlatformRoomPost(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requirePlatformAdmin();
    const postId = value(formData, "postId", "Post", 40);
    const post = await prisma.vipRoomPost.findUnique({ where: { id: postId }, select: { id: true, room: { select: { slug: true } } } });
    if (!post) throw new Error("This post no longer exists.");
    await prisma.vipRoomPost.delete({ where: { id: postId } });
    revalidatePath(`/dashboard/rooms/${post.room.slug}`);
    revalidatePath(`/app/rooms/${post.room.slug}`);
    return { success: true, message: "Message deleted." };
  } catch (error) {
    return actionFailure(error, "The message could not be deleted.");
  }
}

export async function deletePlatformRoom(
  _state: PlatformRoomActionState = emptyState,
  formData: FormData,
): Promise<PlatformRoomActionState> {
  try {
    const admin = await requirePlatformAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const result = await prisma.$transaction(async (transaction) => {
      const room = await transaction.vipRoom.findUnique({
        where: { id: roomId },
        include: { _count: { select: { assignments: true, transactions: true, posts: true } } },
      });
      if (!room) throw new Error("This room no longer exists.");
      if (room._count.assignments || room._count.transactions || room._count.posts) {
        return { success: false as const, message: "This room has assignment, post, or transaction history and cannot be deleted." };
      }
      await transaction.vipRoom.delete({ where: { id: roomId } });
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "PLATFORM_ROOM_DELETED", subjectId: room.id, details: { slug: room.slug, name: room.name } },
      });
      return { success: true as const, slug: room.slug, name: room.name };
    });
    if (!result.success) return result;
    refreshRoomViews(result.slug);
    return { success: true, message: `${result.name} has been deleted.` };
  } catch (error) {
    return actionFailure(error, "The room could not be deleted. Try again.");
  }
}