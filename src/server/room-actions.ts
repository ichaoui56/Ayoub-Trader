"use server";

import { AttachmentType, MembershipStatus, PostKind, Prisma, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getActiveAdmin } from "./dashboard-auth";
import { pinata } from "../lib/utils/pinata";
import { prisma } from "./prisma";
import { createAdminNotification } from "./admin-notifications";

export type PlatformRoomActionState = { success: boolean; message: string; slug?: string };
const emptyState: PlatformRoomActionState = { success: false, message: "" };

function value(formData: FormData, key: string, label: string, maxLength: number, optional = false) {
  const raw = formData.get(key);
  if (typeof raw !== "string") {
    if (optional && raw === null) return "";
    throw new Error(`${label} is invalid.`);
  }
  const cleaned = raw.trim();
  if (!cleaned && !optional) throw new Error(`${label} is required.`);
  if (cleaned.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  return cleaned;
}

function failure(error: unknown, fallback: string): PlatformRoomActionState {
  if (error instanceof Error && !(error instanceof Prisma.PrismaClientKnownRequestError)) return { success: false, message: error.message };
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { success: false, message: "That room or room grant already exists." };
  console.error("[platform-rooms] Room action failed:", error);
  return { success: false, message: fallback };
}

function refreshRoom(slug?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/rooms");
  revalidatePath("/app");
  revalidatePath("/app/rooms");
  if (slug) {
    revalidatePath(`/dashboard/rooms/${slug}`);
    revalidatePath(`/app/rooms/${slug}`);
  }
}

async function requireAdmin() {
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
  membership: "all" | "MEMBERSHIP";
  sort: "recent" | "oldest" | "name" | "expiration" | "assigned";
};

function displayName(user: { firstName: string; lastName: string }) {
  return `${user.firstName} ${user.lastName}`.trim();
}

export async function getPlatformRoomMembers(filters: PlatformRoomMemberFilters) {
  await requireAdmin();
  const now = new Date();
  const rows = await prisma.roomAccess.findMany({
    where: { roomId: filters.roomId, user: { role: UserRole.CUSTOMER } },
    include: { user: { select: { id: true, username: true, email: true, firstName: true, lastName: true, phone: true, isActive: true, memberships: { orderBy: [{ expiresAt: "desc" }, { createdAt: "desc" }] } } } },
  });
  const search = filters.search.trim().toLowerCase();
  const filtered = rows.map(({ id, createdAt, user }) => {
    const activeMembership = user.memberships.find((membership) => membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now);
    const membership = activeMembership ?? user.memberships[0];
    if (!membership) return null;
    const eligible = user.isActive && membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now;
    return {
      assignmentId: id,
      customerId: user.id,
      clientId: user.username,
      name: displayName(user),
      email: user.email,
      phone: user.phone,
      membershipId: membership.id,
      membershipType: "MEMBERSHIP",
      membershipStatus: user.isActive ? membership.status : "SUSPENDED",
      accessStatus: eligible ? "ACTIVE" : membership.status === "SUSPENDED" || !user.isActive ? "SUSPENDED" : "EXPIRED",
      startsAt: membership.startsAt.toISOString(),
      expiresAt: membership.expiresAt.toISOString(),
      assignedAt: createdAt.toISOString(),
    };
  }).filter((row): row is NonNullable<typeof row> => Boolean(row))
    .filter((member) => !search || [member.name, member.email, member.clientId, member.phone].some((text) => text.toLowerCase().includes(search)))
    .filter((member) => filters.status === "all" || (filters.status === "active" ? member.accessStatus === "ACTIVE" : filters.status === "suspended" ? member.accessStatus === "SUSPENDED" : member.accessStatus === "EXPIRED"));
  filtered.sort((first, second) => filters.sort === "name"
    ? first.name.localeCompare(second.name)
    : filters.sort === "oldest"
      ? first.assignedAt.localeCompare(second.assignedAt)
      : filters.sort === "expiration"
        ? first.expiresAt.localeCompare(second.expiresAt)
        : second.assignedAt.localeCompare(first.assignedAt));
  const pageSize = [10, 20, 50, 100].includes(filters.pageSize) ? filters.pageSize : 10;
  const page = Math.max(1, Math.floor(filters.page) || 1);
  const total = filtered.length;
  const eligibleCustomers = await prisma.user.count({
    where: {
      role: UserRole.CUSTOMER,
      isActive: true,
      roomAccesses: { none: { roomId: filters.roomId } },
      memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } },
    },
  });
  return {
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    stats: {
      total: rows.length,
      activeAccess: rows.filter(({ user }) => user.isActive && user.memberships.some((membership) => membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now)).length,
      expiredMemberships: rows.filter(({ user }) => !user.memberships.some((membership) => membership.status === MembershipStatus.ACTIVE && membership.expiresAt > now) && user.memberships.every((membership) => membership.status !== MembershipStatus.SUSPENDED)).length,
      suspendedMemberships: rows.filter(({ user }) => !user.isActive || user.memberships.some((membership) => membership.status === MembershipStatus.SUSPENDED)).length,
      eligibleCustomers,
    },
    membershipTypes: ["MEMBERSHIP"],
  };
}

export async function getPlatformRoomEligibleCustomers(input: { roomId: string; page: number; pageSize: 10 | 20 | 50 | 100; search: string; membership: "all" | "MEMBERSHIP" }) {
  await requireAdmin();
  const now = new Date();
  const pageSize = [10, 20, 50, 100].includes(input.pageSize) ? input.pageSize : 10;
  const page = Math.max(1, Math.floor(input.page) || 1);
  const search = input.search.trim();
  const where: Prisma.UserWhereInput = {
    role: UserRole.CUSTOMER,
    isActive: true,
    roomAccesses: { none: { roomId: input.roomId } },
    memberships: { some: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } } },
    ...(search ? { OR: [
      { firstName: { contains: search } },
      { lastName: { contains: search } },
      { username: { contains: search } },
      { email: { contains: search } },
      { phone: { contains: search } },
    ] } : {}),
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { id: true, username: true, email: true, firstName: true, lastName: true, memberships: { where: { status: MembershipStatus.ACTIVE, expiresAt: { gt: now } }, orderBy: { expiresAt: "desc" }, take: 1, select: { id: true, status: true, expiresAt: true } } },
    }),
  ]);
  return {
    items: users.flatMap((user) => {
      const membership = user.memberships[0];
      return membership ? [{ customerId: user.id, membershipId: membership.id, clientId: user.username, name: displayName(user), email: user.email, membershipType: "MEMBERSHIP", membershipStatus: membership.status, expiresAt: membership.expiresAt.toISOString() }] : [];
    }),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    membershipTypes: ["MEMBERSHIP"],
    roomPublished: true,
  };
}

export async function createPlatformRoom(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const name = value(formData, "name", "Room name", 120);
    const description = value(formData, "description", "Description", 2000, true);
    const coverImage = value(formData, "coverImage", "Cover image", 1000, true) || null;
    const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/g, "");
    if (!slug || slug === "new") throw new Error("Choose a room name that can be used as a URL.");
    const room = await prisma.room.create({ data: { slug, name, description, coverImage, isPublished: true }, select: { slug: true } });
    refreshRoom(room.slug);
    return { success: true, message: `${name} has been created.`, slug: room.slug };
  } catch (error) {
    return failure(error, "The room could not be created.");
  }
}

export async function assignPlatformRoomCustomer(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    const admin = await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const membershipId = value(formData, "membershipId", "Membership", 40);
    const membership = await prisma.membership.findFirst({
      where: { id: membershipId, status: MembershipStatus.ACTIVE, expiresAt: { gt: new Date() }, user: { is: { role: UserRole.CUSTOMER, isActive: true } } },
      select: { userId: true, user: { select: { firstName: true, lastName: true } } },
    });
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { id: true, slug: true } });
    if (!membership || !room) throw new Error("An active customer membership and room are required.");
    await prisma.$transaction(async (transaction) => {
      await transaction.roomAccess.create({ data: { userId: membership.userId, roomId, grantedById: admin.id } });
      await createAdminNotification(transaction, {
        customerId: membership.userId,
        type: "ROOM_ACCESS_GRANTED",
        title: "Private room access granted",
        message: `You now have access to ${room.slug}.`,
        href: `/app/rooms/${room.slug}`,
        metadata: { roomSlug: room.slug },
      });
    });
    refreshRoom(room.slug);
    return { success: true, message: `${displayName(membership.user)} was assigned to the room.` };
  } catch (error) {
    return failure(error, "The customer could not be assigned to the room.");
  }
}

export async function assignPlatformRoomCustomers(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    const admin = await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const submittedIds = formData.getAll("membershipIds");
    if (!submittedIds.length || submittedIds.length > 100 || submittedIds.some((id) => typeof id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(id))) throw new Error("Select between one and 100 eligible customers.");
    const membershipIds = [...new Set(submittedIds as string[])];
    const [room, memberships] = await Promise.all([
      prisma.room.findUnique({ where: { id: roomId }, select: { id: true, slug: true } }),
      prisma.membership.findMany({ where: { id: { in: membershipIds }, status: MembershipStatus.ACTIVE, expiresAt: { gt: new Date() }, user: { is: { role: UserRole.CUSTOMER, isActive: true } } }, select: { id: true, userId: true } }),
    ]);
    if (!room || memberships.length !== membershipIds.length || new Set(memberships.map(({ userId }) => userId)).size !== memberships.length) throw new Error("One or more selected customers are no longer eligible.");
    await prisma.$transaction(async (transaction) => {
      await transaction.roomAccess.createMany({ data: memberships.map(({ userId }) => ({ userId, roomId, grantedById: admin.id })), skipDuplicates: true });
      await Promise.all(memberships.map(({ userId }) => createAdminNotification(transaction, {
        customerId: userId,
        type: "ROOM_ACCESS_GRANTED",
        title: "Private room access granted",
        message: `You now have access to ${room.slug}.`,
        href: `/app/rooms/${room.slug}`,
        metadata: { roomSlug: room.slug },
      })));
    });
    refreshRoom(room.slug);
    return { success: true, message: `${memberships.length} customer${memberships.length === 1 ? "" : "s"} assigned to the room.` };
  } catch (error) {
    return failure(error, "The selected customers could not be assigned.");
  }
}

export async function removePlatformRoomCustomer(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const assignmentId = value(formData, "assignmentId", "Room access", 40);
    const access = await prisma.roomAccess.findFirst({ where: { id: assignmentId, roomId }, select: { id: true, userId: true, room: { select: { slug: true } } } });
    if (!access) throw new Error("This room access grant no longer exists.");
    await prisma.$transaction(async (transaction) => {
      await transaction.roomAccess.delete({ where: { id: access.id } });
      await createAdminNotification(transaction, {
        customerId: access.userId,
        type: "ROOM_ACCESS_REVOKED",
        title: "Private room access updated",
        message: `Your access to ${access.room.slug} has been revoked.`,
        href: "/app/profile",
        metadata: { roomSlug: access.room.slug },
      });
    });
    refreshRoom(access.room.slug);
    return { success: true, message: "Room access was revoked." };
  } catch (error) {
    return failure(error, "The room access grant could not be revoked.");
  }
}

export async function removePlatformRoomCustomers(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const submittedIds = formData.getAll("assignmentIds");
    if (!submittedIds.length || submittedIds.length > 100 || submittedIds.some((id) => typeof id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(id))) throw new Error("Select between one and 100 room grants.");
    const ids = [...new Set(submittedIds as string[])];
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { slug: true } });
    const accesses = await prisma.roomAccess.findMany({ where: { id: { in: ids }, roomId }, select: { id: true, userId: true } });
    const deleted = await prisma.roomAccess.deleteMany({ where: { id: { in: ids }, roomId } });
    if (!room || deleted.count !== ids.length || accesses.length !== ids.length) throw new Error("One or more selected room grants no longer exist.");
    await prisma.$transaction((transaction) => Promise.all(accesses.map(({ userId }) => createAdminNotification(transaction, {
      customerId: userId,
      type: "ROOM_ACCESS_REVOKED",
      title: "Private room access updated",
      message: `Your access to ${room.slug} has been revoked.`,
      href: "/app/profile",
      metadata: { roomSlug: room.slug },
    }))));
    refreshRoom(room.slug);
    return { success: true, message: `${deleted.count} room access grant${deleted.count === 1 ? "" : "s"} revoked.` };
  } catch (error) {
    return failure(error, "The selected room grants could not be revoked.");
  }
}

export async function updatePlatformRoom(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const name = value(formData, "name", "Room name", 120);
    const description = value(formData, "description", "Description", 2000, true);
    const coverImage = value(formData, "coverImage", "Cover image", 1000, true) || null;
    const isPublished = formData.get("isPublished") === "on";
    const room = await prisma.room.update({ where: { id: roomId }, data: { name, description, coverImage, isPublished }, select: { slug: true } });
    refreshRoom(room.slug);
    return { success: true, message: "Room details have been updated.", slug: room.slug };
  } catch (error) {
    return failure(error, "The room could not be updated.");
  }
}

export async function deletePlatformRoom(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { slug: true, name: true } });
    if (!room) throw new Error("This room no longer exists.");
    await prisma.room.delete({ where: { id: roomId } });
    refreshRoom(room.slug);
    return { success: true, message: `${room.name} was deleted.` };
  } catch (error) {
    return failure(error, "The room could not be deleted.");
  }
}

function signatureMatches(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/png") return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  if (type === "image/webp") return String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  if (type === "image/gif") return ["GIF87a", "GIF89a"].includes(String.fromCharCode(...bytes.subarray(0, 6)));
  return type.startsWith("audio/") && bytes.length > 8;
}

export async function publishPlatformRoomPost(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    const admin = await requireAdmin();
    const roomId = value(formData, "roomId", "Room", 40);
    const body = value(formData, "body", "Post content", 20000, true);
    const files = formData.getAll("attachments").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (!body && !files.length) throw new Error("Write a message or attach an image or voice message.");
    if (files.length > 10) throw new Error("Attach no more than ten files.");
    const uploaded: Array<{ type: AttachmentType; url: string; mimeType: string; sizeBytes: number }> = [];
    let totalBytes = 0;
    for (const file of files) {
      const mimeType = file.type.split(";", 1)[0].trim().toLowerCase();
      const type = mimeType.startsWith("image/") ? AttachmentType.IMAGE : mimeType.startsWith("audio/") ? AttachmentType.VOICE : null;
      if (!type || !(type === AttachmentType.IMAGE ? ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mimeType) : ["audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/wav", "audio/x-wav"].includes(mimeType))) throw new Error("Attachments must be supported image or audio files.");
      const maxBytes = type === AttachmentType.IMAGE ? 8_000_000 : 20_000_000;
      if (file.size > maxBytes) throw new Error(type === AttachmentType.IMAGE ? "Each image must be 8 MB or smaller." : "Each voice message must be 20 MB or smaller.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!signatureMatches(mimeType, bytes)) throw new Error("An attachment does not match its declared file type.");
      totalBytes += bytes.byteLength;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "room-media";
      const { cid } = await pinata.upload.public.file(new File([bytes], safeName, { type: mimeType }));
      const url = await pinata.gateways.public.convert(cid);
      uploaded.push({ type, url, mimeType, sizeBytes: bytes.byteLength });
    }
    if (totalBytes > 30_000_000) throw new Error("All attachments together must be 30 MB or smaller.");
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { slug: true, isPublished: true } });
    if (!room?.isPublished) throw new Error("Publish the room before posting content.");
    const hasImage = uploaded.some((attachment) => attachment.type === AttachmentType.IMAGE);
    const hasVoice = uploaded.some((attachment) => attachment.type === AttachmentType.VOICE);
    const kind = hasImage && hasVoice || (body && uploaded.length) ? PostKind.MIXED : hasVoice ? PostKind.VOICE : hasImage ? PostKind.IMAGE : PostKind.TEXT;
    await prisma.roomPost.create({
      data: {
        roomId,
        authorId: admin.id,
        kind,
        body,
        isPinned: formData.get("isPinned") === "on",
        attachments: { create: uploaded.map((attachment) => ({ ...attachment })) },
      },
    });
    const members = await prisma.roomAccess.findMany({ where: { roomId, user: { isActive: true } }, select: { userId: true } });
    await prisma.$transaction((transaction) => Promise.all(members.map(({ userId }) => createAdminNotification(transaction, {
      customerId: userId,
      type: "ROOM_POST_CREATED",
      title: "New private room update",
      message: body ? `New post in ${room.slug}: ${body.slice(0, 180)}` : `New media post in ${room.slug}.`,
      href: `/app/rooms/${room.slug}`,
      metadata: { roomSlug: room.slug },
    }))));
    refreshRoom(room.slug);
    return { success: true, message: "Room post published." };
  } catch (error) {
    return failure(error, "The room post could not be published.");
  }
}

export async function getPlatformRoomAttachment(id: string) {
  await requireAdmin();
  const attachment = await prisma.roomAttachment.findUnique({ where: { id }, select: { url: true, mimeType: true } });
  if (!attachment) throw new Error("This attachment is unavailable.");
  return attachment;
}

export async function editPlatformRoomPost(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const postId = value(formData, "postId", "Post", 40);
    const body = value(formData, "body", "Post content", 20000);
    const post = await prisma.roomPost.update({ where: { id: postId }, data: { body }, select: { room: { select: { slug: true } } } });
    refreshRoom(post.room.slug);
    return { success: true, message: "Post updated." };
  } catch (error) {
    return failure(error, "The post could not be updated.");
  }
}

export async function togglePlatformRoomPostPin(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const postId = value(formData, "postId", "Post", 40);
    const post = await prisma.roomPost.findUnique({ where: { id: postId }, select: { isPinned: true, room: { select: { slug: true } } } });
    if (!post) throw new Error("This post no longer exists.");
    await prisma.roomPost.update({ where: { id: postId }, data: { isPinned: !post.isPinned } });
    refreshRoom(post.room.slug);
    return { success: true, message: post.isPinned ? "Post unpinned." : "Post pinned." };
  } catch (error) {
    return failure(error, "The post could not be updated.");
  }
}

export async function deletePlatformRoomPost(_state: PlatformRoomActionState = emptyState, formData: FormData): Promise<PlatformRoomActionState> {
  try {
    await requireAdmin();
    const postId = value(formData, "postId", "Post", 40);
    const post = await prisma.roomPost.findUnique({ where: { id: postId }, select: { room: { select: { slug: true } } } });
    if (!post) throw new Error("This post no longer exists.");
    await prisma.roomPost.delete({ where: { id: postId } });
    refreshRoom(post.room.slug);
    return { success: true, message: "Post deleted." };
  } catch (error) {
    return failure(error, "The post could not be deleted.");
  }
}