import "server-only";

import { Prisma } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";
import { getCopyTradingSettings } from "./copy-trading-queries";

const coachingSubscriptionInclude = {
  plan: true,
  sessions: { orderBy: [{ date: "asc" }, { startTime: "asc" }] },
} satisfies Prisma.CoachingSubscriptionInclude;

export async function getCustomerCoachingData() {
  const client = await getVipClient();
  if (!client) throw new Error("Sign in required.");

  const now = new Date();
  const [plans, subscriptions, availabilities, copyTradingSettings, bookedSessions] = await Promise.all([
    prisma.coachingPlan.findMany({ where: { isActive: true }, orderBy: [{ isFeatured: "desc" }, { price: "asc" }] }),
    prisma.coachingSubscription.findMany({
      where: { userId: client.id },
      include: coachingSubscriptionInclude,
      orderBy: { createdAt: "desc" },
    }),
    prisma.coachingAvailability.findMany({ where: { isActive: true }, orderBy: [{ weekday: "asc" }, { startTime: "asc" }] }),
    getCopyTradingSettings(),
    prisma.coachingSession.findMany({
      where: { status: { in: ["SCHEDULED", "COMPLETED"] } },
      select: { date: true, startTime: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
  ]);

  const subscriptionsWithState = subscriptions.map((subscription) => {
    const expired = subscription.status === "ACTIVE" && subscription.endDate && subscription.endDate <= now;
    return {
      ...serializeSubscription(subscription),
      status: expired ? "EXPIRED" : subscription.status,
    };
  });

  return {
    client: { id: client.id, name: client.name, username: client.username, email: client.email },
    plans: plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      price: Number(plan.price),
      sessionsPerWeek: plan.sessionsPerWeek,
      monthlySessionCredits: plan.monthlySessionCredits,
      isFeatured: plan.isFeatured,
    })),
    subscriptions: subscriptionsWithState,
    whatsappUrl: copyTradingSettings.whatsappUrl,
    availabilities: availabilities.map((availability) => ({
      id: availability.id,
      weekday: availability.weekday,
      startTime: availability.startTime,
      endTime: availability.endTime,
    })),
    bookedSessions: bookedSessions.map((session) => ({
      date: session.date.toISOString().slice(0, 10),
      startTime: session.startTime,
    })),
  };
}

function serializeSubscription(subscription: Prisma.CoachingSubscriptionGetPayload<{ include: typeof coachingSubscriptionInclude }>) {
  return {
    id: subscription.id,
    status: subscription.status,
    paymentStatus: subscription.paymentStatus,
    paymentProof: subscription.paymentProof,
    paymentReference: subscription.paymentReference,
    price: Number(subscription.price),
    startDate: subscription.startDate?.toISOString() ?? null,
    endDate: subscription.endDate?.toISOString() ?? null,
    totalSessions: subscription.totalSessions,
    usedSessions: subscription.usedSessions,
    remainingSessions: subscription.remainingSessions,
    createdAt: subscription.createdAt.toISOString(),
    plan: {
      id: subscription.plan.id,
      name: subscription.plan.name,
      description: subscription.plan.description,
      sessionsPerWeek: subscription.plan.sessionsPerWeek,
      monthlySessionCredits: subscription.plan.monthlySessionCredits,
    },
    sessions: subscription.sessions.map((session) => ({
      id: session.id,
      date: session.date.toISOString(),
      startTime: session.startTime,
      endTime: session.endTime,
      status: session.status,
      meetingUrl: session.meetingUrl,
      notes: session.notes,
      creditDeducted: session.creditDeducted,
    })),
  };
}

export async function getAdminCoachingData() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Administrator access required.");

  const now = new Date();
  const [plans, subscriptions, availabilities, sessions] = await Promise.all([
    prisma.coachingPlan.findMany({ orderBy: [{ isActive: "desc" }, { isFeatured: "desc" }, { createdAt: "desc" }], include: { subscriptions: { select: { id: true } } } }),
    prisma.coachingSubscription.findMany({
      include: {
        plan: true,
        user: { select: { id: true, firstName: true, lastName: true, username: true, email: true, phone: true, profileImage: true } },
        sessions: { orderBy: [{ date: "desc" }, { startTime: "desc" }] },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.coachingAvailability.findMany({ orderBy: [{ weekday: "asc" }, { startTime: "asc" }] }),
    prisma.coachingSession.findMany({
      include: { user: { select: { id: true, firstName: true, lastName: true, username: true, email: true } }, subscription: { include: { plan: true } } },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
  ]);

  return {
    plans: plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      price: Number(plan.price),
      sessionsPerWeek: plan.sessionsPerWeek,
      monthlySessionCredits: plan.monthlySessionCredits,
      isActive: plan.isActive,
      isFeatured: plan.isFeatured,
      subscribers: plan.subscriptions.length,
    })),
    subscriptions: subscriptions.map((subscription) => ({
      id: subscription.id,
      status: subscription.status,
      paymentStatus: subscription.paymentStatus,
      paymentProof: subscription.paymentProof,
      paymentReference: subscription.paymentReference,
      price: Number(subscription.price),
      startDate: subscription.startDate?.toISOString() ?? null,
      endDate: subscription.endDate?.toISOString() ?? null,
      totalSessions: subscription.totalSessions,
      usedSessions: subscription.usedSessions,
      remainingSessions: subscription.remainingSessions,
      createdAt: subscription.createdAt.toISOString(),
      plan: { id: subscription.plan.id, name: subscription.plan.name },
      customer: { id: subscription.user.id, name: `${subscription.user.firstName} ${subscription.user.lastName}`.trim(), username: subscription.user.username, email: subscription.user.email, phone: subscription.user.phone, profileImage: subscription.user.profileImage },
      sessions: subscription.sessions.map((session) => ({
        id: session.id,
        date: session.date.toISOString(),
        startTime: session.startTime,
        endTime: session.endTime,
        status: session.status,
        meetingUrl: session.meetingUrl,
        notes: session.notes,
        creditDeducted: session.creditDeducted,
      })),
    })),
    availabilities: availabilities.map((availability) => ({ id: availability.id, weekday: availability.weekday, startTime: availability.startTime, endTime: availability.endTime, isActive: availability.isActive })),
    sessions: sessions.map((session) => ({
      id: session.id,
      date: session.date.toISOString(),
      startTime: session.startTime,
      endTime: session.endTime,
      status: session.status,
      meetingUrl: session.meetingUrl,
      notes: session.notes,
      creditDeducted: session.creditDeducted,
      customer: { id: session.user.id, name: `${session.user.firstName} ${session.user.lastName}`.trim(), username: session.user.username, email: session.user.email },
      planName: session.subscription.plan.name,
    })),
    stats: {
      totalSubscribers: new Set(subscriptions.map((subscription) => subscription.userId)).size,
      activeSubscriptions: subscriptions.filter((subscription) => subscription.status === "ACTIVE" && subscription.endDate && subscription.endDate > now).length,
      pendingSubscriptions: subscriptions.filter((subscription) => subscription.status === "PENDING").length,
      expiredSubscriptions: subscriptions.filter((subscription) => subscription.status === "EXPIRED" || (subscription.status === "ACTIVE" && subscription.endDate && subscription.endDate <= now)).length,
      pendingPayments: subscriptions.filter((subscription) => subscription.paymentStatus === "PENDING").length,
      upcomingSessions: sessions.filter((session) => session.status === "SCHEDULED" && session.date >= now).length,
      completedSessions: sessions.filter((session) => session.status === "COMPLETED").length,
      availablePlans: plans.filter((plan) => plan.isActive).length,
    },
  };
}
