"use server";

import { CopyTradingStatus, Prisma, PrivateRoomRequestStatus, TradingCustomerAccountStatus, VipBrokerOption } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

async function requireAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");
  return admin;
}

function text(formData: FormData, key: string, label: string, maxLength: number, required?: true): string;
function text(formData: FormData, key: string, label: string, maxLength: number, required: false): string | null;
function text(formData: FormData, key: string, label: string, maxLength: number, required = true): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") {
    if (!required) return null;
    throw new Error(`${label} is required.`);
  }
  const cleaned = value.trim();
  if (!cleaned) return required ? (() => { throw new Error(`${label} is required.`); })() : null;
  if (cleaned.length > maxLength) throw new Error(`${label} is invalid.`);
  return cleaned;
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

function refreshCustomer(customerId: string) {
  revalidatePath("/dashboard/users");
  revalidatePath(`/dashboard/users/${customerId}`);
  revalidatePath("/dashboard");
  revalidatePath("/vip/dashboard");
  revalidatePath("/vip/dashboard/rooms");
  revalidatePath("/app");
  revalidatePath("/app/rooms");
  revalidatePath("/app/copy-trading");
}

export async function createPlatformCustomer(_previousState: { success: boolean; message: string }, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const name = text(formData, "name", "Full name", 120);
    const phone = text(formData, "phone", "Phone number", 40);
    const email = text(formData, "email", "Email", 254).toLowerCase();
    const password = text(formData, "password", "Password", 128);
    const confirmPassword = text(formData, "confirmPassword", "Confirm password", 128);
    const roomIdsInput = formData.getAll("roomIds");
    if (roomIdsInput.length > 100 || roomIdsInput.some((value) => typeof value !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(value))) {
      throw new Error("Choose valid rooms (up to 100).");
    }
    const roomIds = [...new Set(roomIdsInput as string[])];
    const accessMonths = roomIds.length ? Number(text(formData, "accessMonths", "Room access duration", 3)) : 1;

    if (name.length < 2) throw new Error("Enter a valid full name.");
    if (!/^\+?[0-9 ()-]{7,40}$/.test(phone)) throw new Error("Enter a valid phone number.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (password.length < 10) throw new Error("Use a password with at least 10 characters.");
    if (password !== confirmPassword) throw new Error("The passwords do not match.");
    if (roomIds.length && (!Number.isInteger(accessMonths) || accessMonths < 1 || accessMonths > 120)) {
      throw new Error("Choose a room access duration from 1 to 120 months.");
    }

    const passwordHash = await import("./vip-auth").then(({ hashVipPassword }) => hashVipPassword(password));
    const customer = await prisma.$transaction(async (transaction) => {
      if (await transaction.tradingCustomer.findUnique({ where: { phone }, select: { id: true } })) {
        throw new Error("A customer already uses this phone number.");
      }
      if (await transaction.tradingCustomer.findFirst({ where: { OR: [{ email }, { account: { is: { email } } }] }, select: { id: true } })) {
        throw new Error("A customer already uses this email address.");
      }

      const rooms = roomIds.length
        ? await transaction.vipRoom.findMany({ where: { id: { in: roomIds }, isPublished: true }, select: { id: true, name: true, slug: true } })
        : [];
      if (rooms.length !== roomIds.length) throw new Error("One or more selected rooms are no longer available.");

      const created = await transaction.tradingCustomer.create({ data: { name, phone, email } });
      const usernamePrefix = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "-").replace(/^[^a-z0-9]+/, "").slice(0, 20) || "customer";
      await transaction.tradingCustomerAccount.create({
        data: {
          customerId: created.id,
          username: `${usernamePrefix}-${created.id.slice(-8).toLowerCase()}`,
          email,
          passwordHash,
          accountStatus: TradingCustomerAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });

      if (rooms.length) {
        const startsAt = new Date();
        const expiresAt = addCalendarMonths(startsAt, accessMonths);
        const application = await transaction.privateRoomRequest.create({
          data: {
            customerId: created.id,
            brokerOption: VipBrokerOption.OUR_BROKER,
            status: PrivateRoomRequestStatus.VIP_ACTIVE,
            vipGrantedAt: startsAt,
            vipExpiresAt: expiresAt,
          },
        });
        const membership = await transaction.vipMembership.create({
          data: {
            customerId: created.id,
            applicationId: application.id,
            brokerOption: VipBrokerOption.OUR_BROKER,
            status: "ACTIVE",
            startsAt,
            expiresAt,
            activatedById: admin.id,
          },
        });
        await transaction.vipRoomAssignment.createMany({
          data: rooms.map((room) => ({ customerId: created.id, membershipId: membership.id, roomId: room.id })),
        });
        await transaction.vipNotification.create({
          data: { customerId: created.id, title: "Private room access activated", message: `Your selected room access is active until ${expiresAt.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}.` },
        });
        await transaction.vipAuditLog.create({
          data: { actorId: admin.id, action: "VIP_MEMBERSHIP_CONFIGURED", subjectId: created.id, details: { membershipId: membership.id, roomIds, accessMonths, membershipExpiry: expiresAt.toISOString() } },
        });
      }

      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "CUSTOMER_CREATED", subjectId: created.id, details: { name, phone, email, emailVerified: true, roomIds } },
      });
      return { created, roomSlugs: rooms.map((room) => room.slug) };
    });
    refreshCustomer(customer.created.id);
    for (const slug of customer.roomSlugs) revalidatePath(`/dashboard/rooms/${slug}`);
    return { success: true, message: `${name} was added with a verified account.` };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { success: false, message: "A customer already uses that email address or phone number." };
      return { success: false, message: "The customer could not be created. Please try again." };
    }
    return {
      success: false,
      message: error instanceof Error ? error.message : "The customer could not be created. Please try again.",
    };
  }
}

function randomPassword() {
  return `A${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}!`;
}

export async function updatePlatformCustomer(_previousState: { success: boolean; message: string }, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const customerId = text(formData, "customerId", "Customer", 40);
    const name = text(formData, "name", "Full name", 120);
    const phone = text(formData, "phone", "Phone number", 40);
    const email = text(formData, "email", "Email", 254, false)?.toLowerCase() ?? null;
    if (name.length < 2) throw new Error("Enter a valid full name.");
    if (!/^\+?[0-9 ()-]{7,40}$/.test(phone)) throw new Error("Enter a valid phone number.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");

    await prisma.$transaction(async (transaction) => {
      const customer = await transaction.tradingCustomer.findUnique({ where: { id: customerId }, include: { account: true } });
      if (!customer) throw new Error("This customer no longer exists.");
      const phoneOwner = await transaction.tradingCustomer.findFirst({ where: { phone, id: { not: customerId } }, select: { id: true } });
      if (phoneOwner) throw new Error("A customer already uses this phone number.");
      if (email) {
        const emailOwner = await transaction.tradingCustomer.findFirst({ where: { id: { not: customerId }, OR: [{ email }, { account: { is: { email } } }] }, select: { id: true } });
        if (emailOwner) throw new Error("A customer already uses this email address.");
      }
      const customerEmail = email ?? customer.account?.email ?? null;
      await transaction.tradingCustomer.update({ where: { id: customerId }, data: { name, phone, email: customerEmail } });
      if (customer.account) {
        await transaction.tradingCustomerAccount.update({ where: { customerId }, data: email ? { email } : {} });
      } else if (email) {
        const username = email.split("@")[0].replace(/[^a-zA-Z0-9_.-]/g, "-").slice(0, 80);
        const passwordHash = await import("./vip-auth").then(({ hashVipPassword }) => hashVipPassword(randomPassword()));
        await transaction.tradingCustomerAccount.create({ data: { customerId, username, email, passwordHash, accountStatus: TradingCustomerAccountStatus.ACTIVE, emailVerifiedAt: new Date() } });
      }
      await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "CUSTOMER_UPDATED", subjectId: customerId, details: { name, phone, email: customerEmail } } });
    });
    refreshCustomer(customerId);
    return { success: true, message: "Customer details updated." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { success: false, message: "A customer already uses that email address or phone number." };
    }
    return { success: false, message: error instanceof Error ? error.message : "The customer could not be updated." };
  }
}

export async function deletePlatformCustomer(_previousState: { success: boolean; message: string }, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const customerId = text(formData, "customerId", "Customer", 40);
    const confirmation = text(formData, "confirmation", "Confirmation", 80);
    const deletedCustomer = await prisma.$transaction(async (transaction) => {
      const customer = await transaction.tradingCustomer.findUnique({ where: { id: customerId }, select: { id: true, name: true, clientId: true } });
      if (!customer) throw new Error("This customer no longer exists.");
      if (confirmation !== `DELETE ${customer.clientId}`) throw new Error("Type the requested confirmation text to delete this customer.");

      await transaction.vipRoomAssignment.deleteMany({ where: { customerId } });
      await transaction.copyTradingRoomEntitlement.deleteMany({ where: { customerId } });
      await transaction.manualPayment.deleteMany({ where: { customerId } });
      await transaction.financialTransaction.deleteMany({ where: { customerId } });
      await transaction.coachingBooking.deleteMany({ where: { customerId } });
      await transaction.copyTradingApplication.deleteMany({ where: { customerId } });
      await transaction.vipMembership.deleteMany({ where: { customerId } });
      await transaction.privateRoomRequest.deleteMany({ where: { customerId } });
      await transaction.vipAuditLog.create({
        data: { actorId: admin.id, action: "CUSTOMER_DELETED", subjectId: customerId, details: { clientId: customer.clientId } },
      });
      await transaction.tradingCustomer.delete({ where: { id: customerId } });
      return customer;
    });

    refreshCustomer(customerId);
    revalidatePath("/dashboard/rooms");
    return { success: true, message: `${deletedCustomer.name} and their linked records were deleted.` };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return { success: false, message: "This customer could not be deleted because linked records are still in use." };
    }
    return { success: false, message: error instanceof Error ? error.message : "The customer could not be deleted." };
  }
}

export async function updatePlatformCustomerAccountStatus(formData: FormData) {
  const admin = await requireAdmin();
  const customerId = text(formData, "customerId", "Customer", 40);
  const status = text(formData, "status", "Account status", 20);
  if (!Object.values(TradingCustomerAccountStatus).includes(status as TradingCustomerAccountStatus)) throw new Error("Choose a valid account status.");

  await prisma.$transaction(async (transaction) => {
    const account = await transaction.tradingCustomerAccount.findUnique({ where: { customerId } });
    if (!account) throw new Error("This customer does not have a login account.");
    await transaction.tradingCustomerAccount.update({ where: { customerId }, data: { accountStatus: status as TradingCustomerAccountStatus, ...(status === TradingCustomerAccountStatus.ACTIVE ? { failedLoginCount: 0, lockedUntil: null } : {}) } });
    await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: `CUSTOMER_ACCOUNT_${status}`, subjectId: customerId, details: { accountStatus: status } } });
  });
  refreshCustomer(customerId);
}

export async function setPlatformPrivateRoomAccess(formData: FormData) {
  const admin = await requireAdmin();
  const customerId = text(formData, "customerId", "Customer", 40);
  const enabled = formData.get("enabled") === "true";
  await prisma.$transaction(async (transaction) => {
    const memberships = await transaction.vipMembership.findMany({ where: { customerId }, orderBy: { createdAt: "desc" } });
    const eligible = memberships.find((membership) => membership.status === "ACTIVE" && membership.expiresAt > new Date());
    if (!eligible && enabled) throw new Error("Assign an active membership before enabling Private Rooms access.");
    if (eligible) {
      await transaction.vipMembership.update({ where: { id: eligible.id }, data: { status: enabled ? "ACTIVE" : "SUSPENDED" } });
      if (eligible.applicationId) {
        await transaction.privateRoomRequest.update({ where: { id: eligible.applicationId }, data: { status: enabled ? "VIP_ACTIVE" : "SUSPENDED" } });
      }
    }
    await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: enabled ? "PRIVATE_ROOM_ACCESS_ENABLED" : "PRIVATE_ROOM_ACCESS_DISABLED", subjectId: customerId, details: { membershipId: eligible?.id ?? null } } });
  });
  refreshCustomer(customerId);
}

export async function setPlatformMembership(formData: FormData) {
  const admin = await requireAdmin();
  const customerId = text(formData, "customerId", "Customer", 40);
  const durationMode = text(formData, "durationMode", "Duration type", 10);
  let startsAt: Date;
  let expiresAt: Date;
  let months: number | null = null;

  if (durationMode === "dates") {
    const startDate = text(formData, "startDate", "Start date", 10);
    const endDate = text(formData, "endDate", "End date", 10);
    startsAt = new Date(`${startDate}T00:00:00.000Z`);
    expiresAt = new Date(`${endDate}T23:59:59.999Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || Number.isNaN(startsAt.getTime()) || Number.isNaN(expiresAt.getTime()) || startsAt.toISOString().slice(0, 10) !== startDate || expiresAt.toISOString().slice(0, 10) !== endDate) {
      throw new Error("Choose valid start and end dates.");
    }
    if (expiresAt <= startsAt) throw new Error("The membership end date must be after the start date.");
  } else if (durationMode === "months") {
    months = Number(text(formData, "months", "Membership duration", 3));
    if (!Number.isInteger(months) || months < 1 || months > 120) throw new Error("Choose a membership duration from 1 to 120 months.");
    startsAt = new Date();
    expiresAt = addCalendarMonths(startsAt, months);
  } else {
    throw new Error("Choose a valid duration type.");
  }

  await prisma.$transaction(async (transaction) => {
    const customer = await transaction.tradingCustomer.findUnique({ where: { id: customerId }, select: { id: true } });
    if (!customer) throw new Error("This customer no longer exists.");

    const existing = await transaction.vipMembership.findFirst({
      where: { customerId },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      await transaction.vipMembership.update({
        where: { id: existing.id },
        data: { brokerOption: existing.brokerOption, status: "ACTIVE", startsAt, expiresAt, activatedById: admin.id },
      });
      if (existing.applicationId) {
        await transaction.privateRoomRequest.update({
          where: { id: existing.applicationId },
          data: { status: PrivateRoomRequestStatus.VIP_ACTIVE, vipGrantedAt: startsAt, vipExpiresAt: expiresAt },
        });
      }
    } else {
      const application = await transaction.privateRoomRequest.create({
        data: { customerId, brokerOption: VipBrokerOption.OUR_BROKER, status: PrivateRoomRequestStatus.VIP_ACTIVE, vipGrantedAt: startsAt, vipExpiresAt: expiresAt },
      });
      await transaction.vipMembership.create({
        data: { customerId, applicationId: application.id, brokerOption: VipBrokerOption.OUR_BROKER, status: "ACTIVE", startsAt, expiresAt, activatedById: admin.id },
      });
    }

    await transaction.vipNotification.create({
      data: { customerId, title: "VIP membership activated", message: months ? `Your membership is active for ${months} month${months === 1 ? "" : "s"}, until ${expiresAt.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}.` : `Your membership is active from ${startsAt.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })} until ${expiresAt.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}.` },
    });
    await transaction.vipAuditLog.create({
      data: { actorId: admin.id, action: "VIP_MEMBERSHIP_CONFIGURED", subjectId: customerId, details: { membershipStart: startsAt.toISOString(), membershipExpiry: expiresAt.toISOString(), durationMonths: months, durationMode } },
    });
  });
  refreshCustomer(customerId);
}

export async function setPlatformCopyTradingAccess(formData: FormData) {
  const admin = await requireAdmin();
  const customerId = text(formData, "customerId", "Customer", 40);
  const enabled = formData.get("enabled") === "true";

  await prisma.$transaction(async (transaction) => {
    let application = await transaction.copyTradingApplication.findFirst({ where: { customerId }, orderBy: { createdAt: "desc" } });
    if (enabled) {
      if (application) {
        await transaction.copyTradingApplication.update({ where: { id: application.id }, data: { status: CopyTradingStatus.ACTIVE, activatedAt: application.activatedAt ?? new Date() } });
      } else {
        application = await transaction.copyTradingApplication.create({ data: { customerId, brokerName: "Ayoub Trader", accountBalance: new Prisma.Decimal(0), status: CopyTradingStatus.ACTIVE, activatedAt: new Date() } });
      }
      const membership = await transaction.vipMembership.findUnique({ where: { copyTradingApplicationId: application.id }, select: { id: true, expiresAt: true } });
      if (membership) {
        await transaction.vipMembership.update({ where: { id: membership.id }, data: { status: membership.expiresAt > new Date() ? "ACTIVE" : "EXPIRED" } });
      } else {
        const vipRoom = await transaction.vipRoom.findFirst({ where: { OR: [{ slug: "vip" }, { category: "VIP" }], isPublished: true }, orderBy: { createdAt: "asc" } });
        if (!vipRoom) throw new Error("Publish a VIP room before activating copy trading.");
        const current = await transaction.copyTradingRoomEntitlement.findUnique({ where: { customerId_roomId: { customerId, roomId: vipRoom.id } } });
        if (current?.revokedAt) {
          await transaction.copyTradingRoomEntitlement.update({ where: { id: current.id }, data: { revokedAt: null, grantedAt: new Date(), applicationId: application.id } });
        } else if (!current) {
          await transaction.copyTradingRoomEntitlement.create({ data: { customerId, roomId: vipRoom.id, applicationId: application.id } });
        }
      }
      await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "COPY_TRADING_ACTIVATED", subjectId: customerId, details: { applicationId: application.id, membershipId: membership?.id ?? null } } });
    } else {
      if (!application) throw new Error("This customer has no copy-trading application.");
      await transaction.copyTradingApplication.update({ where: { id: application.id }, data: { status: CopyTradingStatus.PAUSED } });
      await transaction.copyTradingRoomEntitlement.updateMany({ where: { applicationId: application.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await transaction.vipMembership.updateMany({ where: { copyTradingApplicationId: application.id, status: "ACTIVE" }, data: { status: "SUSPENDED" } });
      await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: "COPY_TRADING_DEACTIVATED", subjectId: customerId, details: { applicationId: application.id } } });
    }
  });
  refreshCustomer(customerId);
}

export async function updatePlatformMeeting(formData: FormData) {
  const admin = await requireAdmin();
  const sessionId = text(formData, "sessionId", "Meeting", 40);
  const decision = text(formData, "decision", "Meeting action", 20);
  let customerId = "";
  await prisma.$transaction(async (transaction) => {
    const session = await transaction.coachingSession.findUnique({ where: { id: sessionId }, include: { booking: true } });
    if (!session) throw new Error("This meeting no longer exists.");
    customerId = session.booking.customerId;
    if (decision === "complete") {
      await transaction.coachingSession.update({ where: { id: sessionId }, data: { status: "COMPLETED" } });
    } else if (decision === "cancel") {
      await transaction.coachingSession.update({ where: { id: sessionId }, data: { status: "CANCELLED" } });
    } else if (decision === "reschedule") {
      const date = text(formData, "date", "Meeting date", 10);
      const time = text(formData, "time", "Meeting time", 5);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Choose a valid meeting date and time.");
      const [hour, minute] = time.split(":").map(Number);
      await transaction.coachingSession.update({ where: { id: sessionId }, data: { date: new Date(`${date}T00:00:00.000Z`), startMinute: hour * 60 + minute } });
    } else {
      throw new Error("Choose a valid meeting action.");
    }
    await transaction.vipAuditLog.create({ data: { actorId: admin.id, action: `MEETING_${decision.toUpperCase()}`, subjectId: sessionId, details: { customerId: session.booking.customerId, decision } } });
  });
  refreshCustomer(customerId);
}
