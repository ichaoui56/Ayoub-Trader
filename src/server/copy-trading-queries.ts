import "server-only";

import { CopyTradingStatus, Prisma } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { prisma } from "./prisma";

export type CopyTradingAdminFilters = {
  q?: string;
  status?: string;
  broker?: string;
  registrationType?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export async function getCopyTradingAdminData(filters: CopyTradingAdminFilters = {}) {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("An active administrator is required.");

  const pageSize = [10, 20, 50].includes(filters.pageSize ?? 20) ? (filters.pageSize ?? 20) : 20;
  const page = Math.max(1, filters.page ?? 1);
  const query = filters.q?.trim();
  const where: Prisma.CopyTradingApplicationWhereInput = {};
  if (query) {
    where.OR = [
      { customer: { name: { contains: query, mode: "insensitive" } } },
      { customer: { email: { contains: query, mode: "insensitive" } } },
      { customer: { phone: { contains: query, mode: "insensitive" } } },
      { brokerLogin: { contains: query, mode: "insensitive" } },
      { accountLogin: { contains: query, mode: "insensitive" } },
    ];
  }
  if (["PENDING", "NEW", "UNDER_REVIEW", "AUTHORIZED", "APPROVED", "ACTIVE", "PAUSED", "REJECTED"].includes(filters.status ?? "")) {
    where.status = filters.status as CopyTradingStatus;
  }
  if (filters.broker?.trim()) where.brokerName = { contains: filters.broker.trim(), mode: "insensitive" };
  if (["REFERRAL", "EXISTING_BROKER"].includes(filters.registrationType ?? "")) {
    where.registrationType = filters.registrationType as "REFERRAL" | "EXISTING_BROKER";
  }

  const [applications, total, pending, underReview, approved, rejected, active, settingsRows, brokers, rooms] = await Promise.all([
    prisma.copyTradingApplication.findMany({
      where,
      orderBy: filters.sort === "oldest" ? { submittedAt: "asc" } : { submittedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { customer: { select: { id: true, clientId: true, name: true, phone: true, email: true, account: { select: { email: true } } } }, balanceVerifiedBy: { select: { username: true } }, approvedBy: { select: { username: true } } },
    }),
    prisma.copyTradingApplication.count({ where }),
    prisma.copyTradingApplication.count({ where: { status: { in: [CopyTradingStatus.PENDING, CopyTradingStatus.NEW] } } }),
    prisma.copyTradingApplication.count({ where: { status: CopyTradingStatus.UNDER_REVIEW } }),
    prisma.copyTradingApplication.count({ where: { status: CopyTradingStatus.APPROVED } }),
    prisma.copyTradingApplication.count({ where: { status: CopyTradingStatus.REJECTED } }),
    prisma.copyTradingApplication.count({ where: { status: { in: [CopyTradingStatus.APPROVED, CopyTradingStatus.ACTIVE] } } }),
    prisma.vipPlatformSetting.findMany({ where: { key: { in: ["copyTradingMinimumBalance", "brokerReferralUrl", "copyTradingBrokerPromo", "whatsappNumber", "copyTradingApplicationsEnabled"] } } }),
    prisma.copyTradingApplication.findMany({ distinct: ["brokerName"], select: { brokerName: true }, orderBy: { brokerName: "asc" }, take: 100 }),
    prisma.vipRoom.findMany({ where: { isPublished: true }, orderBy: { name: "asc" }, select: { id: true, name: true, category: true } }),
  ]);

  const values = Object.fromEntries(settingsRows.map((setting) => [setting.key, setting.value]));
  return {
    applications: applications.map((application) => ({
      ...application,
      accountBalance: Number(application.accountBalance),
      verifiedBalance: application.verifiedBalance ? Number(application.verifiedBalance) : null,
      minimumBalanceRequired: Number(application.minimumBalanceRequired),
      submittedAt: application.submittedAt.toISOString(),
      createdAt: application.createdAt.toISOString(),
      updatedAt: application.updatedAt.toISOString(),
      reviewedAt: application.reviewedAt?.toISOString() ?? null,
      approvedAt: application.approvedAt?.toISOString() ?? null,
      rejectedAt: application.rejectedAt?.toISOString() ?? null,
      balanceVerifiedAt: application.balanceVerifiedAt?.toISOString() ?? null,
      activatedAt: application.activatedAt?.toISOString() ?? null,
      brokerPasswordEncrypted: null,
    })),
    stats: { total, pending, underReview, approved, rejected, active },
    pagination: { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) },
    brokers: brokers.map((item) => item.brokerName),
    rooms,
    settings: {
      minimumBalance: values.copyTradingMinimumBalance ?? "20",
      brokerReferralUrl: values.brokerReferralUrl ?? process.env.AYOUB_BROKER_REFERRAL_URL ?? "",
      brokerPromo: values.copyTradingBrokerPromo ?? "Register through Ayoub's official broker referral link and benefit from a 100% bonus according to the broker's applicable promotional terms.",
      whatsappNumber: values.whatsappNumber ?? process.env.AYOUB_WHATSAPP_NUMBER ?? "",
      applicationsEnabled: values.copyTradingApplicationsEnabled !== "false",
    },
  };
}
