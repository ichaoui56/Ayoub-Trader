"use server";

import { Prisma, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearDashboardSession, setDashboardSession } from "./dashboard-auth";
import { prisma } from "./prisma";
import { clearVipClientSession, getVipClient, hashVipPassword, setVipClientSession, verifyVipPassword } from "./vip-auth";

export type CustomerAuthActionState = { success: boolean; message: string };
export type CustomerProfileActionState = { success: boolean; message: string };

function formString(data: FormData, key: string, label: string, maxLength: number) {
  const raw = data.get(key);
  if (typeof raw !== "string") throw new Error(`${label} is invalid.`);
  const value = raw.trim();
  if (!value) throw new Error(`${label} is required.`);
  if (value.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  return value;
}

function normalizePhone(value: string) {
  const entered = value.replace(/[\s().-]/g, "");
  const normalized = entered.startsWith("00") ? `+${entered.slice(2)}` : entered;
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) throw new Error("Enter a phone number in international format, such as +212… .");
  return normalized;
}

function splitName(value: string) {
  const [firstName, ...rest] = value.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") || firstName };
}

function actionFailure(error: unknown): CustomerAuthActionState {
  if (error instanceof Error && !(error instanceof Prisma.PrismaClientKnownRequestError)) return { success: false, message: error.message };
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { success: false, message: "An account already uses that email, username, or phone number." };
  console.error("[customer-auth] Authentication action failed:", error);
  return { success: false, message: "We could not complete your request. Please try again." };
}

export async function registerCustomer(_state: CustomerAuthActionState, data: FormData): Promise<CustomerAuthActionState> {
  try {
    const name = formString(data, "name", "Full name", 120);
    const { firstName, lastName } = splitName(name);
    const phone = normalizePhone(formString(data, "phone", "Phone number", 40));
    const username = formString(data, "username", "Username", 30).toLowerCase();
    const email = formString(data, "email", "Email address", 254).toLowerCase();
    const password = formString(data, "password", "Password", 128);
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) throw new Error("Use 3 to 30 lowercase letters, numbers, dots, underscores, or hyphens for your username.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (password.length < 10) throw new Error("Use a password with at least 10 characters.");
    await prisma.user.create({ data: { role: UserRole.CUSTOMER, username, email, phone, firstName, lastName, passwordHash: await hashVipPassword(password) } });
    return { success: true, message: "Your account is ready. Sign in to continue." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function signInCustomer(_state: CustomerAuthActionState, data: FormData): Promise<CustomerAuthActionState> {
  let destination: "/dashboard" | "/app" = "/app";
  try {
    const identifier = formString(data, "identifier", "Email address or username", 254).toLowerCase();
    const password = formString(data, "password", "Password", 128);
    const user = await prisma.user.findFirst({
      where: { OR: [{ username: identifier }, { email: identifier }] },
      select: { id: true, role: true, isActive: true, passwordHash: true },
    });
    if (!user || !user.isActive || !(await verifyVipPassword(password, user.passwordHash))) {
      return { success: false, message: "Email, username, or password did not match." };
    }
    if (user.role === UserRole.ADMIN) {
      await clearVipClientSession();
      await setDashboardSession(user.id);
      destination = "/dashboard";
    } else {
      await clearDashboardSession();
      await setVipClientSession(user.id);
    }
  } catch (error) {
    return actionFailure(error);
  }
  redirect(destination);
}

export async function signOutCustomer() {
  await clearVipClientSession();
  redirect("/vip/login");
}

export async function updateCustomerProfile(_state: CustomerProfileActionState, data: FormData): Promise<CustomerProfileActionState> {
  const client = await getVipClient();
  if (!client) return { success: false, message: "Sign in to update your profile." };
  try {
    const name = formString(data, "name", "Full name", 120);
    const { firstName, lastName } = splitName(name);
    const phone = normalizePhone(formString(data, "phone", "Phone number", 40));
    const currentPassword = formString(data, "currentPassword", "Current password", 128);
    const newPassword = data.get("newPassword");
    const confirmPassword = data.get("confirmPassword");
    if (typeof newPassword !== "string" || newPassword.length > 128) throw new Error("The new password is invalid.");
    if (typeof confirmPassword !== "string" || confirmPassword.length > 128) throw new Error("Password confirmation is invalid.");
    if (newPassword !== confirmPassword) throw new Error("New passwords do not match.");
    const user = await prisma.user.findUnique({ where: { id: client.id }, select: { passwordHash: true, isActive: true } });
    if (!user?.isActive || !(await verifyVipPassword(currentPassword, user.passwordHash))) throw new Error("Your current password did not match.");
    if (newPassword && newPassword.length < 10) throw new Error("New passwords must have at least 10 characters.");
    await prisma.user.update({
      where: { id: client.id },
      data: { firstName, lastName, phone, ...(newPassword ? { passwordHash: await hashVipPassword(newPassword) } : {}) },
    });
    revalidatePath("/app");
    revalidatePath("/app/profile");
    return { success: true, message: "Your profile has been updated." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { success: false, message: "That phone number is already in use." };
    return { success: false, message: error instanceof Error ? error.message : "We could not update your profile." };
  }
}