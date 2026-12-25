"use server";

import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CopyTradingStatus, CopyTradingType } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";
import { createAdminNotification } from "./admin-notifications";

async function requireCustomer() {
  const client = await getVipClient();
  if (!client) throw new Error("Sign in required.");
  return client;
}

async function requireAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Administrator access required.");
  return admin;
}

function encryptionKey() {
  const secret = process.env.COPY_TRADING_KEY ?? process.env.TRANSFER_DASHBOARD_SECRET;
  if (!secret || secret.length < 32) throw new Error("Set COPY_TRADING_KEY to a random secret of at least 32 characters.");
  return createHash("sha256").update(secret).digest();
}

function encryptAccessKey(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aesgcm$${iv.toString("base64")}$${tag.toString("base64")}$${encrypted.toString("base64")}`;
}

function decryptAccessKey(value: string) {
  const [algorithm, ivPart, tagPart, encryptedPart, extra] = value.split("$");
  if (algorithm !== "aesgcm" || !ivPart || !tagPart || !encryptedPart || extra) throw new Error("Stored Access Key cannot be read.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedPart, "base64")), decipher.final()]).toString("utf8");
}

const ourBrokerSchema = z.object({ proofImage: z.string().trim().max(2_000).optional() });

export async function submitOurBrokerApplication(formData: FormData) {
  const client = await requireCustomer();
  const parsed = ourBrokerSchema.safeParse({ proofImage: String(formData.get("proofImage") ?? "").trim() || undefined });
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  const existing = await prisma.copyTradingAccount.findUnique({ where: { userId: client.id } });
  if (existing) return { ok: false, errors: { form: ["A Copy Trading account already exists for this customer."] } };

  await prisma.$transaction(async (transaction) => {
    await transaction.copyTradingAccount.create({
      data: {
        userId: client.id,
        type: CopyTradingType.OUR_BROKER,
        status: CopyTradingStatus.PENDING,
        proofImage: parsed.data.proofImage,
        submittedAt: new Date(),
      },
    });
    await createAdminNotification(transaction, {
      customerId: null,
      type: "COPY_TRADING_OUR_BROKER_SUBMITTED",
      title: "Copy trading application submitted",
      message: "A customer submitted an application through the Ayoub Trader broker.",
      href: "/dashboard/copy-trading",
      metadata: { copyTradingType: "OUR_BROKER" },
    });
  });
  revalidatePath("/app/copy-trading");
  revalidatePath("/dashboard/copy-trading");
  revalidatePath("/dashboard/notifications");
  return { ok: true };
}

const yourBrokerSchema = z.object({
  brokerName: z.string().trim().min(1, "Enter your broker name.").max(120),
  accountLogin: z.string().trim().min(1, "Enter your trading account login.").max(120),
  tradingServer: z.string().trim().min(1, "Enter your trading server.").max(120),
  accessKey: z.string().trim().min(1, "Enter your access key.").max(500),
  confirmed: z.literal("on", { error: "Confirm that the information is correct." }),
});

export async function submitYourBrokerApplication(formData: FormData) {
  const client = await requireCustomer();
  const parsed = yourBrokerSchema.safeParse({
    brokerName: String(formData.get("brokerName") ?? ""),
    accountLogin: String(formData.get("accountLogin") ?? ""),
    tradingServer: String(formData.get("tradingServer") ?? ""),
    accessKey: String(formData.get("accessKey") ?? ""),
    confirmed: String(formData.get("confirmed") ?? ""),
  });
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  const existing = await prisma.copyTradingAccount.findUnique({ where: { userId: client.id } });
  if (existing) return { ok: false, errors: { form: ["A Copy Trading account already exists for this customer."] } };

  await prisma.$transaction(async (transaction) => {
    await transaction.copyTradingAccount.create({
      data: {
        userId: client.id,
        type: CopyTradingType.YOUR_BROKER,
        status: CopyTradingStatus.PENDING,
        brokerName: parsed.data.brokerName,
        accountLogin: parsed.data.accountLogin,
        serverName: parsed.data.tradingServer,
        accessKey: encryptAccessKey(parsed.data.accessKey),
        submittedAt: new Date(),
      },
    });
    await createAdminNotification(transaction, {
      customerId: null,
      type: "COPY_TRADING_EXTERNAL_BROKER_SUBMITTED",
      title: "Copy trading broker details submitted",
      message: `A customer submitted details for ${parsed.data.brokerName}.`,
      href: "/dashboard/copy-trading",
      metadata: { copyTradingType: "YOUR_BROKER", brokerName: parsed.data.brokerName },
    });
  });
  revalidatePath("/app/copy-trading");
  revalidatePath("/dashboard/copy-trading");
  revalidatePath("/dashboard/notifications");
  return { ok: true };
}

const settingsSchema = z.object({
  brokerUrl: z.string().trim().url("Enter a valid affiliate URL.").or(z.literal("")),
  whatsappUrl: z.string().trim().url("Enter a valid WhatsApp URL.").or(z.literal("")),
  minBalanceRequired: z.coerce.number().finite().nonnegative(),
});

export async function updateCopyTradingSettings(formData: FormData) {
  await requireAdmin();
  const parsed = settingsSchema.safeParse({
    brokerUrl: String(formData.get("brokerUrl") ?? ""),
    whatsappUrl: String(formData.get("whatsappUrl") ?? ""),
    minBalanceRequired: String(formData.get("minBalanceRequired") ?? "200"),
  });
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  await prisma.copyTradingSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...parsed.data },
    update: parsed.data,
  });
  revalidatePath("/app/copy-trading");
  revalidatePath("/dashboard/copy-trading");
  return { ok: true };
}

const dateOnlySchema = z.string().trim().refine((value) => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid date.").transform((value) => value ? new Date(`${value}T00:00:00.000Z`) : null);

const accountDetailsSchema = z.object({
  brokerName: z.string().trim().min(1, "Broker name is required.").max(120).optional(),
  activatedAt: dateOnlySchema.optional(),
  expiresAt: dateOnlySchema.optional(),
}).refine((values) => Object.values(values).some((value) => value !== undefined), "Choose a detail to update.");

export async function updateCopyTradingAccountDetails(accountId: string, updates: { brokerName?: string; activatedAt?: string; expiresAt?: string }) {
  await requireAdmin();
  const parsed = accountDetailsSchema.safeParse(updates);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid account details." };

  const account = await prisma.copyTradingAccount.findUnique({ where: { id: accountId }, select: { id: true } });
  if (!account) return { ok: false as const, error: "Copy Trading account not found." };

  const updated = await prisma.copyTradingAccount.update({
    where: { id: accountId },
    data: parsed.data,
    select: { brokerName: true, activatedAt: true, expiresAt: true },
  });
  revalidatePath("/app/copy-trading");
  revalidatePath("/dashboard/copy-trading");
  revalidatePath("/dashboard/users");
  return {
    ok: true as const,
    account: {
      brokerName: updated.brokerName,
      activatedAt: updated.activatedAt?.toISOString() ?? null,
      expiresAt: updated.expiresAt?.toISOString() ?? null,
    },
  };
}

export async function revealCustomerCopyTradingAccessKey(accountId: string) {
  const customer = await requireCustomer();
  const account = await prisma.copyTradingAccount.findFirst({
    where: { id: accountId, userId: customer.id, type: CopyTradingType.YOUR_BROKER },
  });
  if (!account?.accessKey) throw new Error("Access Key not found.");
  return { accessKey: decryptAccessKey(account.accessKey) };
}

export async function revealCopyTradingAccessKey(accountId: string) {
  await requireAdmin();
  const account = await prisma.copyTradingAccount.findFirst({
    where: { id: accountId, type: CopyTradingType.YOUR_BROKER },
  });
  if (!account?.accessKey) throw new Error("Access Key not found.");

  return { accessKey: decryptAccessKey(account.accessKey) };
}

function activationExpiration(base: Date, durationMonths: number) {
  const result = new Date(base);
  result.setMonth(result.getMonth() + durationMonths);
  return result;
}

const durationSchema = z.number().int().min(1).max(60);

export async function reviewCopyTradingAccount(accountId: string, action: "approve" | "reject" | "activate" | "suspend" | "reactivate" | "extend", adminNote = "", verifiedBalance?: number, durationMonths = 1) {
  const admin = await requireAdmin();
  const account = await prisma.copyTradingAccount.findUnique({ where: { id: accountId }, include: { user: true } });
  if (!account) throw new Error("Copy Trading account not found.");

  const now = new Date();
  const parsedDuration = durationSchema.safeParse(durationMonths);
  if (action !== "reject" && action !== "suspend" && !parsedDuration.success) {
    throw new Error("Choose an activation duration between 1 and 60 months.");
  }
  const duration = parsedDuration.success ? parsedDuration.data : 1;

  let status: CopyTradingStatus;
  let expiresAt: Date | null | undefined;
  if (action === "reject") status = CopyTradingStatus.REJECTED;
  else if (action === "suspend") status = CopyTradingStatus.SUSPENDED;
  else status = CopyTradingStatus.APPROVED;

  if (action === "approve" || action === "activate") {
    expiresAt = activationExpiration(now, duration);
  } else if (action === "reactivate") {
    expiresAt = activationExpiration(now, duration);
  } else if (action === "extend") {
    const base = account.expiresAt && account.expiresAt > now ? account.expiresAt : now;
    expiresAt = activationExpiration(base, duration);
  }

  await prisma.$transaction(async (tx) => {
    await tx.copyTradingAccount.update({
      where: { id: accountId },
      data: {
        status,
        adminNote: adminNote.trim().slice(0, 2_000),
        reviewedAt: now,
        reviewedById: admin.id,
        verifiedBalance: typeof verifiedBalance === "number" && Number.isFinite(verifiedBalance) ? verifiedBalance : account.verifiedBalance,
        activatedAt: action === "approve" || action === "activate" || action === "reactivate" ? (account.activatedAt ?? now) : account.activatedAt,
        expiresAt: expiresAt === undefined ? account.expiresAt : expiresAt,
      },
    });

    const copyTradingTitles: Record<typeof action, [string, string]> = {
      approve: ["Copy Trading approved", `Your Copy Trading account has been approved${adminNote.trim() ? `: ${adminNote.trim()}` : "."}`],
      activate: ["Copy Trading activated", `Your Copy Trading account is now active${adminNote.trim() ? `: ${adminNote.trim()}` : "."}`],
      reactivate: ["Copy Trading reactivated", `Your Copy Trading account has been reactivated${adminNote.trim() ? `: ${adminNote.trim()}` : "."}`],
      extend: ["Copy Trading access extended", `Your Copy Trading access has been extended${adminNote.trim() ? `: ${adminNote.trim()}` : "."}`],
      reject: ["Copy Trading application rejected", `Your Copy Trading application was rejected${adminNote.trim() ? `: ${adminNote.trim()}` : "."}`],
      suspend: ["Copy Trading account suspended", `Your Copy Trading account has been suspended${adminNote.trim() ? `: ${adminNote.trim()}` : "."}`],
    };
    const [copyTradingTitle, copyTradingMessage] = copyTradingTitles[action];
    await createAdminNotification(tx, { customerId: account.userId, type: `COPY_TRADING_${action.toUpperCase()}`, title: copyTradingTitle, message: copyTradingMessage, href: "/app/copy-trading", metadata: { accountId } });

    if (action === "approve" || action === "activate" || action === "reactivate" || action === "extend") {
      const rooms = await tx.room.findMany({ where: { isPublished: true }, select: { id: true } });
      await Promise.all(rooms.map((room) => tx.roomAccess.upsert({
        where: { userId_roomId: { userId: account.userId, roomId: room.id } },
        create: { userId: account.userId, roomId: room.id, grantedById: admin.id },
        update: {},
      })));
    }
  });

  revalidatePath("/app/copy-trading");
  revalidatePath("/app/rooms");
  revalidatePath("/dashboard/copy-trading");
  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function activateCustomerCopyTrading(userId: string, durationMonths = 1, adminNote = "") {
  const admin = await requireAdmin();
  const parsedDuration = durationSchema.safeParse(durationMonths);
  if (!parsedDuration.success) return { ok: false, error: "Choose an activation duration between 1 and 60 months." };

  const user = await prisma.user.findFirst({
    where: { id: userId, role: "CUSTOMER", isActive: true },
  });
  if (!user) return { ok: false, error: "Customer not found or inactive." };

  const existing = await prisma.copyTradingAccount.findUnique({ where: { userId } });
  const now = new Date();
  if (existing?.status === CopyTradingStatus.APPROVED && existing.expiresAt && existing.expiresAt > now) {
    return { ok: false, error: "This customer already has active copy trading access." };
  }

  await prisma.$transaction(async (tx) => {
    if (existing) {
      await tx.copyTradingAccount.update({
        where: { id: existing.id },
        data: {
          type: CopyTradingType.OUR_BROKER,
          status: CopyTradingStatus.APPROVED,
          adminNote: adminNote.trim().slice(0, 2_000),
          reviewedAt: now,
          reviewedById: admin.id,
          activatedAt: now,
          expiresAt: activationExpiration(now, parsedDuration.data),
        },
      });
    } else {
      await tx.copyTradingAccount.create({
        data: {
          userId,
          type: CopyTradingType.OUR_BROKER,
          status: CopyTradingStatus.APPROVED,
          adminNote: adminNote.trim().slice(0, 2_000),
          submittedAt: now,
          reviewedAt: now,
          reviewedById: admin.id,
          activatedAt: now,
          expiresAt: activationExpiration(now, parsedDuration.data),
        },
      });
    }

    const rooms = await tx.room.findMany({ where: { isPublished: true }, select: { id: true } });
    await Promise.all(rooms.map((room) => tx.roomAccess.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      create: { userId, roomId: room.id, grantedById: admin.id },
      update: {},
    })));
  });

  revalidatePath("/app/copy-trading");
  revalidatePath("/app/rooms");
  revalidatePath("/dashboard/copy-trading");
  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function markCopyTradingWhatsAppConfirmed(accountId: string) {
  await requireAdmin();
  const account = await prisma.copyTradingAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error("Copy Trading account not found.");
  const marker = "[WhatsApp verification manually confirmed]";
  await prisma.copyTradingAccount.update({
    where: { id: accountId },
    data: { adminNote: account.adminNote.includes(marker) ? account.adminNote : `${marker}\n${account.adminNote}`.trim().slice(0, 2_000) },
  });
  revalidatePath("/dashboard/copy-trading");
  return { ok: true };
}
