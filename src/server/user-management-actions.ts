"use server";

import { randomBytes } from "node:crypto";
import { MembershipStatus, Prisma, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getActiveAdmin } from "./dashboard-auth";
import { hashVipPassword } from "./vip-auth";
import { prisma } from "./prisma";

type ActionState = { success: boolean; message: string };

async function requireAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");
  return admin;
}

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

function normalizePhone(value: string) {
  const input = value.replace(/[\s().-]/g, "");
  const phone = input.startsWith("00") ? `+${input.slice(2)}` : input;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error("Enter a phone number in E.164 format, such as +212… .");
  return phone;
}

function splitName(name: string) {
  const [firstName, ...rest] = name.split(/\s+/);
  return { firstName, lastName: rest.join(" ") || firstName };
}

function addMonths(date: Date, count: number) {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + count);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
}

function refreshUser(id?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/users");
  if (id) revalidatePath(`/dashboard/users/${id}`);
  revalidatePath("/dashboard/rooms");
  revalidatePath("/app");
  revalidatePath("/app/rooms");
}

function failure(error: unknown, fallback: string): ActionState {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { success: false, message: "That email, username, or phone number is already in use." };
  }
  return { success: false, message: error instanceof Error ? error.message : fallback };
}

export async function createPlatformCustomer(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const admin = await requireAdmin();
    const fullName = value(formData, "name", "Full name", 120);
    const { firstName, lastName } = splitName(fullName);
    const phone = normalizePhone(value(formData, "phone", "Phone number", 40));
    const email = value(formData, "email", "Email", 254).toLowerCase();
    const password = value(formData, "password", "Password", 128);
    const confirmation = value(formData, "confirmPassword", "Confirm password", 128);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (password.length < 10) throw new Error("Use a password with at least 10 characters.");
    if (password !== confirmation) throw new Error("The passwords do not match.");

    const submittedRoomIds = formData.getAll("roomIds");
    if (submittedRoomIds.length > 100 || submittedRoomIds.some((item) => typeof item !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(item))) throw new Error("Choose up to 100 valid rooms.");
    const roomIds = [...new Set(submittedRoomIds as string[])];
    const months = roomIds.length ? Number(value(formData, "accessMonths", "Membership duration", 3)) : 0;
    if (roomIds.length && (!Number.isInteger(months) || months < 1 || months > 120)) throw new Error("Choose a membership duration from 1 to 120 months.");

    const usernameInput = value(formData, "username", "Username", 30, true).toLowerCase();
    const username = usernameInput || `${email.split("@")[0].replace(/[^a-z0-9._-]/g, "-").slice(0, 20)}-${randomBytes(3).toString("hex")}`;
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) throw new Error("Use 3 to 30 lowercase letters, numbers, dots, underscores, or hyphens for the username.");
    const rooms = roomIds.length ? await prisma.room.findMany({ where: { id: { in: roomIds } }, select: { id: true } }) : [];
    if (rooms.length !== roomIds.length) throw new Error("One or more selected rooms are no longer available.");

    const user = await prisma.$transaction(async (transaction) => {
      const created = await transaction.user.create({
        data: { role: UserRole.CUSTOMER, username, email, phone, firstName, lastName, passwordHash: await hashVipPassword(password) },
        select: { id: true },
      });
      if (rooms.length) {
        const startsAt = new Date();
        const expiresAt = addMonths(startsAt, months);
        await transaction.membership.create({
          data: {
            userId: created.id,
            status: MembershipStatus.ACTIVE,
            startsAt,
            expiresAt,
          },
        });
        await transaction.roomAccess.createMany({ data: rooms.map(({ id }) => ({ userId: created.id, roomId: id, grantedById: admin.id })) });
      }
      return created;
    });
    refreshUser(user.id);
    return { success: true, message: `${fullName} was added as a customer.` };
  } catch (error) {
    return failure(error, "The customer could not be created.");
  }
}

export async function setPlatformMembership(formData: FormData) {
  await requireAdmin();
  const userId = value(formData, "customerId", "Customer", 40);
  const durationMode = value(formData, "durationMode", "Duration type", 10);
  let startsAt: Date;
  let expiresAt: Date;
  if (durationMode === "dates") {
    const startDate = value(formData, "startDate", "Start date", 10);
    const endDate = value(formData, "endDate", "End date", 10);
    startsAt = new Date(`${startDate}T00:00:00.000Z`);
    expiresAt = new Date(`${endDate}T23:59:59.999Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || Number.isNaN(startsAt.getTime()) || Number.isNaN(expiresAt.getTime()) || expiresAt <= startsAt) throw new Error("Choose valid start and end dates, with the end date after the start date.");
  } else if (durationMode === "months") {
    const months = Number(value(formData, "months", "Membership duration", 3));
    if (!Number.isInteger(months) || months < 1 || months > 120) throw new Error("Choose a membership duration from 1 to 120 months.");
    startsAt = new Date();
    expiresAt = addMonths(startsAt, months);
  } else {
    throw new Error("Choose a valid duration type.");
  }
  const user = await prisma.user.findFirst({ where: { id: userId, role: UserRole.CUSTOMER, isActive: true }, select: { id: true } });
  if (!user) throw new Error("This active customer no longer exists.");
  await prisma.membership.create({ data: { userId, status: MembershipStatus.ACTIVE, startsAt, expiresAt } });
  refreshUser(userId);
}

export async function setPlatformPrivateRoomAccess(formData: FormData) {
  const admin = await requireAdmin();
  const userId = value(formData, "customerId", "Customer", 40);
  const submittedIds = formData.getAll("roomIds");
  if (submittedIds.length > 100 || submittedIds.some((item) => typeof item !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(item))) throw new Error("Choose up to 100 valid rooms.");
  const roomIds = [...new Set(submittedIds as string[])];
  const now = new Date();
  const user = await prisma.user.findFirst({
    where: { id: userId, role: UserRole.CUSTOMER, isActive: true, memberships: { some: { status: MembershipStatus.ACTIVE, startsAt: { lte: now }, expiresAt: { gt: now } } } },
    select: { id: true },
  });
  if (!user) throw new Error("Room access requires an active customer with a currently valid membership.");
  const rooms = roomIds.length ? await prisma.room.findMany({ where: { id: { in: roomIds } }, select: { id: true } }) : [];
  if (rooms.length !== roomIds.length) throw new Error("One or more selected rooms are no longer available.");
  await prisma.$transaction(async (transaction) => {
    await transaction.roomAccess.deleteMany({ where: { userId, ...(roomIds.length ? { roomId: { notIn: roomIds } } : {}) } });
    if (roomIds.length) await transaction.roomAccess.createMany({ data: roomIds.map((roomId) => ({ userId, roomId, grantedById: admin.id })), skipDuplicates: true });
  });
  refreshUser(userId);
}