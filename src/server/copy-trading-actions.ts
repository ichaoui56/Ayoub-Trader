"use server";

import { CopyTradingStatus, Prisma, VipBrokerOption } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

function field(formData: FormData, key: string, label: string, maxLength = 200) {
  const value = formData.get(key);
  if (typeof value !== "string") throw new Error(`${label} is required.`);
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) throw new Error(`${label} is invalid.`);
  return cleaned;
}

function optionalField(formData: FormData, key: string, maxLength = 500) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim().slice(0, maxLength) : null;
}

async function requireAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Only an active administrator can manage Copy Trading.");
  return admin;
}

function refresh(applicationId?: string) {
  revalidatePath("/dashboard/copy-trading");
  revalidatePath("/dashboard/users");
  revalidatePath("/app/copy-trading");
  revalidatePath("/app/rooms");
  if (applicationId) revalidatePath(`/dashboard/copy-trading/${applicationId}`);
}

async function getMinimumBalance() {
  const setting = await prisma.vipPlatformSetting.findUnique({ where: { key: "copyTradingMinimumBalance" }, select: { value: true } });
  const minimum = Number(setting?.value ?? "20");
  if (!Number.isFinite(minimum) || minimum < 0) throw new Error("The configured minimum balance is invalid.");
  return new Prisma.Decimal(minimum);
}

function addCalendarMonths(date: Date, count: number) {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + count);
  const endOfMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, endOfMonth));
  return result;
}

export async function markCopyTradingUnderReview(formData: FormData) {
  const admin = await requireAdmin();
  const id = field(formData, "id", "Application", 40);
  const application = await prisma.copyTradingApplication.findUnique({ where: { id }, select: { id: true, status: true, customerId: true } });
  if (!application || (application.status !== CopyTradingStatus.PENDING && application.status !== CopyTradingStatus.NEW)) {
    throw new Error("Only a pending application can be moved to review.");
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.copyTradingApplication.update({ where: { id }, data: { status: CopyTradingStatus.UNDER_REVIEW, reviewedAt: new Date() } });
    await transaction.vipNotification.create({ data: { customerId: application.customerId, title: "Copy Trading under review", message: "Your Copy Trading application is now under manual review." } });
    await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "COPY_TRADING_UNDER_REVIEW", subjectId: id, details: {} } });
  });
  refresh(id);
}

export async function recordCopyTradingBalanceVerification(formData: FormData) {
  const admin = await requireAdmin();
  const id = field(formData, "id", "Application", 40);
  const rawBalance = field(formData, "verifiedBalance", "Verified balance", 20);
  const balance = Number(rawBalance);
  if (!Number.isFinite(balance) || balance < 0 || balance > 100_000_000) throw new Error("Enter a valid manually verified account balance.");
  const overrideRequested = formData.get("overrideApproval") === "on";
  const overrideReason = optionalField(formData, "overrideReason", 500);
  if (overrideRequested && !overrideReason) throw new Error("A mandatory reason is required for a balance override.");

  const application = await prisma.copyTradingApplication.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!application || application.status === CopyTradingStatus.APPROVED || application.status === CopyTradingStatus.ACTIVE || application.status === CopyTradingStatus.REJECTED) {
    throw new Error("This application cannot be balance-verified in its current status.");
  }
  const minimum = await getMinimumBalance();
  await prisma.$transaction(async (transaction) => {
    await transaction.copyTradingApplication.update({
      where: { id },
      data: {
        status: application.status === CopyTradingStatus.PENDING ? CopyTradingStatus.UNDER_REVIEW : application.status,
        verifiedBalance: new Prisma.Decimal(balance),
        balanceVerifiedAt: new Date(),
        balanceVerifiedById: admin.id,
        minimumBalanceRequired: minimum,
        overrideReason: overrideRequested ? overrideReason : null,
        overrideById: overrideRequested ? admin.id : null,
        adminNotes: optionalField(formData, "adminNotes", 1000),
        reviewedAt: application.status === CopyTradingStatus.PENDING ? new Date() : undefined,
      },
    });
    await transaction.vipAuditLog.create({
      data: { actorId: admin.id, action: "COPY_TRADING_BALANCE_VERIFIED", subjectId: id, details: { verifiedBalance: balance, minimumBalance: Number(minimum), override: overrideRequested, overrideReason: overrideRequested ? overrideReason : null } },
    });
  });
  refresh(id);
}

export async function approveCopyTradingApplication(formData: FormData) {
  const admin = await requireAdmin();
  const id = field(formData, "id", "Application", 40);
  const roomIds = formData.getAll("roomIds").map((value) => typeof value === "string" ? value.trim() : "");
  if (!roomIds.length || roomIds.length > 100 || roomIds.some((roomId) => !roomId || roomId.length > 40) || new Set(roomIds).size !== roomIds.length) {
    throw new Error("Select one or more valid Private Rooms before approving.");
  }
  const minimum = await getMinimumBalance();

  const approved = await prisma.$transaction(async (transaction) => {
    const application = await transaction.copyTradingApplication.findUnique({
      where: { id },
      include: { customer: { select: { id: true, name: true } } },
    });
    if (!application) throw new Error("This Copy Trading application no longer exists.");
    if (application.status === CopyTradingStatus.APPROVED || application.status === CopyTradingStatus.ACTIVE || application.status === CopyTradingStatus.REJECTED) {
      throw new Error("This application has already reached a final status.");
    }
    if (!application.balanceVerifiedAt || !application.verifiedBalance) {
      throw new Error("Record and verify the account balance before approval.");
    }

    const snapshotMinimum = application.minimumBalanceRequired ?? minimum;
    if (Number(application.verifiedBalance) < Number(snapshotMinimum) && !application.overrideById) {
      throw new Error("The verified balance is below the minimum. An authorized balance override is required.");
    }

    const rooms = await transaction.vipRoom.findMany({ where: { id: { in: roomIds }, isPublished: true }, select: { id: true, name: true, slug: true } });
    if (rooms.length !== roomIds.length) throw new Error("One or more selected Private Rooms are no longer available.");

    const now = new Date();
    const expiresAt = addCalendarMonths(now, 2);
    await transaction.copyTradingApplication.update({
      where: { id },
      data: { status: CopyTradingStatus.APPROVED, approvedAt: now, approvedById: admin.id, activatedAt: now },
    });
    const membership = await transaction.vipMembership.create({
      data: {
        customerId: application.customerId,
        copyTradingApplicationId: id,
        brokerOption: VipBrokerOption.OUR_BROKER,
        startsAt: now,
        expiresAt,
        activatedById: admin.id,
      },
    });
    await transaction.vipRoomAssignment.createMany({
      data: rooms.map((room) => ({ customerId: application.customerId, membershipId: membership.id, roomId: room.id })),
    });

    await transaction.vipNotification.create({
      data: { customerId: application.customerId, title: "Copy Trading approved", message: `Your Copy Trading account is active, with two months of membership and access to: ${rooms.map((room) => room.name).join(", ")}.` },
    });
    await transaction.vipAuditLog.create({
      data: { actorId: admin.id, action: "COPY_TRADING_APPROVED_MEMBERSHIP_GRANTED", subjectId: id, details: { customerId: application.customerId, membershipId: membership.id, verifiedBalance: Number(application.verifiedBalance), minimumBalance: Number(snapshotMinimum), roomIds: rooms.map((room) => room.id), roomCount: rooms.length, membershipExpiresAt: expiresAt.toISOString(), override: Boolean(application.overrideById) } },
    });
    return { customerId: application.customerId, roomSlugs: rooms.map((room) => room.slug) };
  });
  refresh(id);
  revalidatePath(`/dashboard/users/${approved.customerId}`);
  revalidatePath("/app");
  for (const slug of approved.roomSlugs) revalidatePath(`/dashboard/rooms/${slug}`);
}

export async function rejectCopyTradingApplication(formData: FormData) {
  const admin = await requireAdmin();
  const id = field(formData, "id", "Application", 40);
  const reason = field(formData, "rejectionReason", "Rejection reason", 1000);
  await prisma.$transaction(async (transaction) => {
    const application = await transaction.copyTradingApplication.findUnique({ where: { id }, select: { id: true, customerId: true, status: true } });
    if (!application) throw new Error("This application no longer exists.");
    if (application.status === CopyTradingStatus.APPROVED || application.status === CopyTradingStatus.ACTIVE) throw new Error("Approved Copy Trading accounts must be deactivated rather than rejected.");
    await transaction.copyTradingApplication.update({ where: { id }, data: { status: CopyTradingStatus.REJECTED, rejectedAt: new Date(), rejectionReason: reason } });
    await transaction.vipNotification.create({ data: { customerId: application.customerId, title: "Copy Trading application rejected", message: `Your Copy Trading application was rejected. Reason: ${reason}` } });
    await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "COPY_TRADING_REJECTED", subjectId: id, details: { reason } } });
  });
  refresh(id);
}

export async function deactivateCopyTradingApplication(formData: FormData) {
  const admin = await requireAdmin();
  const id = field(formData, "id", "Application", 40);
  const reason = optionalField(formData, "deactivationReason", 500);
  await prisma.$transaction(async (transaction) => {
    const application = await transaction.copyTradingApplication.findUnique({ where: { id }, select: { id: true, customerId: true, status: true } });
    if (!application || (application.status !== CopyTradingStatus.APPROVED && application.status !== CopyTradingStatus.ACTIVE && application.status !== CopyTradingStatus.AUTHORIZED)) throw new Error("Only an approved account can be deactivated.");
    await transaction.copyTradingApplication.update({ where: { id }, data: { status: CopyTradingStatus.PAUSED, adminNotes: reason } });
    await transaction.copyTradingRoomEntitlement.updateMany({ where: { applicationId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await transaction.vipMembership.updateMany({ where: { copyTradingApplicationId: id, status: "ACTIVE" }, data: { status: "SUSPENDED" } });
    await transaction.vipNotification.create({ data: { customerId: application.customerId, title: "Copy Trading account paused", message: reason ? `Copy Trading access was paused. Reason: ${reason}` : "Your Copy Trading account was paused by an administrator." } });
    await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "COPY_TRADING_DEACTIVATED_FREE_ROOMS_REVOKED", subjectId: id, details: { reason } } });
  });
  refresh(id);
}

export async function resumeCopyTradingApplication(formData: FormData) {
  const admin = await requireAdmin();
  const id = field(formData, "id", "Application", 40);
  await prisma.$transaction(async (transaction) => {
    const application = await transaction.copyTradingApplication.findUnique({
      where: { id },
      select: { id: true, customerId: true, status: true, activatedAt: true },
    });
    if (!application || application.status !== CopyTradingStatus.PAUSED) {
      throw new Error("Only a paused Copy Trading account can be resumed.");
    }

    const now = new Date();
    await transaction.copyTradingApplication.update({
      where: { id },
      data: { status: CopyTradingStatus.ACTIVE, activatedAt: application.activatedAt ?? now },
    });

    const membership = await transaction.vipMembership.findUnique({ where: { copyTradingApplicationId: id }, select: { id: true, expiresAt: true } });
    let roomCount = 0;
    if (membership) {
      const membershipStatus = membership.expiresAt > now ? "ACTIVE" : "EXPIRED";
      await transaction.vipMembership.update({ where: { id: membership.id }, data: { status: membershipStatus } });
      if (membershipStatus === "ACTIVE") {
        roomCount = await transaction.vipRoomAssignment.count({ where: { membershipId: membership.id, revokedAt: null } });
      }
    } else {
      const rooms = await transaction.vipRoom.findMany({ where: { isPublished: true }, select: { id: true } });
      await Promise.all(rooms.map((room) => transaction.copyTradingRoomEntitlement.upsert({
        where: { customerId_roomId: { customerId: application.customerId, roomId: room.id } },
        update: { applicationId: id, revokedAt: null, grantedAt: now },
        create: { customerId: application.customerId, roomId: room.id, applicationId: id, grantedAt: now },
      })));
      roomCount = rooms.length;
    }

    await transaction.vipNotification.create({
      data: { customerId: application.customerId, title: "Copy Trading access resumed", message: "Your Copy Trading access has been restored." },
    });
    await transaction.vipAuditLog.create({
      data: { actorId: admin.id, action: "COPY_TRADING_RESUMED_ACCESS_RESTORED", subjectId: id, details: { customerId: application.customerId, roomCount } },
    });
  });
  refresh(id);
}

export async function updateCopyTradingSettings(formData: FormData) {
  await requireAdmin();
  const minimum = Number(field(formData, "minimumBalance", "Minimum balance", 20));
  if (!Number.isFinite(minimum) || minimum < 0 || minimum > 100_000_000) throw new Error("Enter a valid minimum balance.");
  const brokerReferralUrl = optionalField(formData, "brokerReferralUrl", 500) ?? "";
  if (brokerReferralUrl && new URL(brokerReferralUrl).protocol !== "https:") throw new Error("The broker referral URL must use HTTPS.");
  const promo = optionalField(formData, "brokerPromo", 1000) ?? "";
  const whatsapp = optionalField(formData, "whatsappNumber", 40) ?? "";
  const entries: Array<[string, string]> = [
    ["copyTradingMinimumBalance", String(minimum)],
    ["brokerReferralUrl", brokerReferralUrl],
    ["copyTradingBrokerPromo", promo],
    ["whatsappNumber", whatsapp],
    ["copyTradingApplicationsEnabled", formData.get("applicationsEnabled") === "on" ? "true" : "false"],
  ];
  await prisma.$transaction(entries.map(([key, value]) => prisma.vipPlatformSetting.upsert({ where: { key }, update: { value }, create: { key, value } })));
  refresh();
}
