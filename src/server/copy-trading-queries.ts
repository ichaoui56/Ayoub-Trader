import "server-only";

import { CopyTradingType } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";

export async function getCopyTradingSettings() {
  return prisma.copyTradingSettings.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
  });
}

export async function getCustomerCopyTradingData() {
  const client = await getVipClient();
  if (!client) throw new Error("Sign in required.");

  const [account, settings] = await Promise.all([
    prisma.copyTradingAccount.findUnique({ where: { userId: client.id } }),
    getCopyTradingSettings(),
  ]);

  return {
    client: {
      id: client.id,
      name: client.name,
      username: client.username,
      email: client.email,
    },
    settings: {
      minBalanceRequired: Number(settings.minBalanceRequired),
      brokerUrl: settings.brokerUrl,
      whatsappUrl: settings.whatsappUrl,
    },
    account: account
      ? {
          id: account.id,
          type: account.type,
          status: account.status,
          proofImage: account.proofImage,
          brokerName: account.brokerName,
          accountLogin: account.accountLogin,
          serverName: account.serverName,
          accessKeySubmitted: Boolean(account.accessKey),
          submittedAt: account.submittedAt.toISOString(),
          reviewedAt: account.reviewedAt?.toISOString() ?? null,
          activatedAt: account.activatedAt?.toISOString() ?? null,
          expiresAt: account.expiresAt?.toISOString() ?? null,
          adminNote: account.adminNote,
          verifiedBalance: account.verifiedBalance ? Number(account.verifiedBalance) : null,
        }
      : null,
  };
}

export async function getAdminCopyTradingData() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Administrator access required.");

  const now = new Date();
  const [accounts, settings, customers] = await Promise.all([
    prisma.copyTradingAccount.findMany({
      orderBy: { submittedAt: "desc" },
      include: { user: { select: { id: true, firstName: true, lastName: true, username: true, email: true } } },
    }),
    getCopyTradingSettings(),
    prisma.user.findMany({
      where: { role: "CUSTOMER", isActive: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        username: true,
        email: true,
        copyTradingAccount: { select: { status: true, expiresAt: true } },
      },
    }),
  ]);

  return {
    accounts: accounts.map((account) => ({
      id: account.id,
      type: account.type,
      status: account.status,
      proofImage: account.proofImage,
      brokerName: account.brokerName,
      accountLogin: account.accountLogin,
      serverName: account.serverName,
      submittedAt: account.submittedAt.toISOString(),
      reviewedAt: account.reviewedAt?.toISOString() ?? null,
      activatedAt: account.activatedAt?.toISOString() ?? null,
      expiresAt: account.expiresAt?.toISOString() ?? null,
      verifiedBalance: account.verifiedBalance ? Number(account.verifiedBalance) : null,
      belowMinApproved: account.belowMinApproved,
      adminNote: account.adminNote,
      customer: {
        id: account.user.id,
        name: `${account.user.firstName} ${account.user.lastName}`.trim(),
        username: account.user.username,
        email: account.user.email,
      },
    })),
    stats: {
      total: accounts.length,
      active: accounts.filter((account) => account.status === "APPROVED" && account.expiresAt && account.expiresAt > now).length,
      pending: accounts.filter((account) => account.status === "PENDING").length,
      ourBroker: accounts.filter((account) => account.type === CopyTradingType.OUR_BROKER).length,
      yourBroker: accounts.filter((account) => account.type === CopyTradingType.YOUR_BROKER).length,
      expired: accounts.filter((account) => account.status === "EXPIRED" || (account.status === "APPROVED" && account.expiresAt && account.expiresAt <= now)).length,
      rejected: accounts.filter((account) => account.status === "REJECTED").length,
      deactivated: accounts.filter((account) => account.status === "SUSPENDED").length,
    },
    eligibleCustomers: customers
      .filter((customer) => {
        const account = customer.copyTradingAccount;
        return !account || account.status !== "APPROVED" || !account.expiresAt || account.expiresAt <= now;
      })
      .map((customer) => ({
        id: customer.id,
        name: `${customer.firstName} ${customer.lastName}`.trim(),
        username: customer.username,
        email: customer.email,
      })),
    settings: {
      minBalanceRequired: Number(settings.minBalanceRequired),
      brokerUrl: settings.brokerUrl,
      whatsappUrl: settings.whatsappUrl,
    },
  };
}
