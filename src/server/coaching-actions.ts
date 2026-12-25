"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CoachingPaymentStatus, CoachingSessionStatus, CoachingSubscriptionStatus, Prisma } from "@prisma/client";
import { getActiveAdmin } from "./dashboard-auth";
import { getVipClient } from "./vip-auth";
import { prisma } from "./prisma";
import { createAdminNotification } from "./admin-notifications";

export type CoachingActionResult = { ok: boolean; error?: string; errors?: Record<string, string[]> };

async function requireCustomer() {
  const customer = await getVipClient();
  if (!customer) throw new Error("Sign in required.");
  return customer;
}

async function requireAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Administrator access required.");
  return admin;
}

function refresh() {
  revalidatePath("/app/coaching");
  revalidatePath("/dashboard/coaching");
  revalidatePath("/dashboard/coaching/plans");
  revalidatePath("/dashboard/users");
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

const planSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000),
  price: z.coerce.number().finite().positive().max(1000000),
  sessionsPerWeek: z.coerce.number().int().min(1).max(7),
  monthlySessionCredits: z.coerce.number().int().min(1).max(100),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
});

export async function saveCoachingPlan(id: string | null, input: unknown): Promise<CoachingActionResult> {
  await requireAdmin();
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  const data = {
    ...parsed.data,
    monthlySessionCredits: parsed.data.sessionsPerWeek * 4,
    price: new Prisma.Decimal(parsed.data.price),
  };
  if (id) await prisma.coachingPlan.update({ where: { id }, data });
  else await prisma.coachingPlan.create({ data });
  refresh();
  return { ok: true };
}

export async function toggleCoachingPlan(id: string, isActive: boolean): Promise<CoachingActionResult> {
  await requireAdmin();
  if (typeof isActive !== "boolean") return { ok: false, error: "Invalid plan status." };
  await prisma.coachingPlan.update({ where: { id }, data: { isActive } });
  refresh();
  return { ok: true };
}

export async function deleteCoachingPlan(id: string): Promise<CoachingActionResult> {
  await requireAdmin();
  const subscriptionCount = await prisma.coachingSubscription.count({ where: { planId: id } });
  if (subscriptionCount > 0) return { ok: false, error: "Plans with subscriptions cannot be deleted. Deactivate the plan instead." };
  await prisma.coachingPlan.delete({ where: { id } });
  refresh();
  return { ok: true };
}

const paymentSchema = z.object({
  planId: z.string().trim().min(1).max(40),
  paymentProof: z.string().trim().max(8000).optional().default(""),
  paymentReference: z.string().trim().max(160).optional(),
});

export async function submitCoachingSubscription(input: unknown): Promise<CoachingActionResult> {
  const customer = await requireCustomer();
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", isActive: true }, select: { id: true } });
  const result = await prisma.$transaction(async (transaction) => {
    const plan = await transaction.coachingPlan.findFirst({ where: { id: parsed.data.planId, isActive: true } });
    if (!plan) throw new Error("This coaching plan is no longer available.");

    const existing = await transaction.coachingSubscription.findFirst({
      where: { userId: customer.id, status: { in: ["PENDING", "ACTIVE"] } },
      orderBy: { createdAt: "desc" },
    });
    if (existing) throw new Error("You already have a pending or active coaching subscription.");

    const subscription = await transaction.coachingSubscription.create({
      data: {
        userId: customer.id,
        planId: plan.id,
        status: CoachingSubscriptionStatus.PENDING,
        price: plan.price,
        totalSessions: plan.monthlySessionCredits,
        remainingSessions: plan.monthlySessionCredits,
        paymentProof: parsed.data.paymentProof || null,
        paymentReference: parsed.data.paymentReference || null,
        paymentStatus: CoachingPaymentStatus.PENDING,
      },
    });

    if (admin) await createAdminNotification(transaction, {
      customerId: null,
      type: "COACHING_PAYMENT_PENDING",
      title: "New coaching payment",
      message: `${customer.name} submitted a payment for ${plan.name}.`,
      href: `/dashboard/coaching?subscription=${subscription.id}`,
    });
    return subscription;
  });
  refresh();
  return { ok: true, error: result.id };
}

export async function approveCoachingSubscription(subscriptionId: string): Promise<CoachingActionResult> {
  const admin = await requireAdmin();
  if (!subscriptionId) return { ok: false, error: "Subscription is required." };

  await prisma.$transaction(async (transaction) => {
    const subscription = await transaction.coachingSubscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true, user: true },
    });
    if (!subscription || subscription.status !== "PENDING" || subscription.paymentStatus !== "PENDING") {
      throw new Error("This payment is no longer awaiting approval.");
    }

    await transaction.coachingSubscription.updateMany({
      where: { userId: subscription.userId, status: "ACTIVE", activeUserId: subscription.userId },
      data: { status: "EXPIRED", activeUserId: null, endDate: new Date() },
    });

    const now = new Date();
    await transaction.coachingSubscription.update({
      where: { id: subscription.id },
      data: {
        status: "ACTIVE",
        activeUserId: subscription.userId,
        paymentStatus: "APPROVED",
        startDate: now,
        endDate: addDays(now, 30),
      },
    });

    const rooms = await transaction.room.findMany({ where: { isPublished: true }, select: { id: true } });
    if (rooms.length) await transaction.roomAccess.createMany({
      data: rooms.map((room) => ({ userId: subscription.userId, roomId: room.id, grantedById: admin.id })),
      skipDuplicates: true,
    });

    await createAdminNotification(transaction, {
      customerId: subscription.userId,
      type: "COACHING_PAYMENT_APPROVED",
      title: "Coaching payment approved",
      message: `Your ${subscription.plan.name} subscription is active.`,
      href: "/app/coaching",
    });
  });
  refresh();
  return { ok: true };
}

const rejectionSchema = z.object({ reason: z.string().trim().min(3).max(500) });

export async function rejectCoachingSubscription(subscriptionId: string, input: unknown): Promise<CoachingActionResult> {
  await requireAdmin();
  const parsed = rejectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  await prisma.$transaction(async (transaction) => {
    const subscription = await transaction.coachingSubscription.findUnique({ where: { id: subscriptionId }, select: { id: true, userId: true, plan: { select: { name: true } }, status: true, paymentStatus: true } });
    if (!subscription || subscription.status !== "PENDING" || subscription.paymentStatus !== "PENDING") throw new Error("This payment is no longer awaiting review.");

    await transaction.coachingSubscription.update({
      where: { id: subscriptionId },
      data: { status: "REJECTED", paymentStatus: "REJECTED", activeUserId: null, paymentReference: `REJECTED: ${parsed.data.reason}` },
    });
    await createAdminNotification(transaction, {
      customerId: subscription.userId,
      type: "COACHING_PAYMENT_REJECTED",
      title: "Coaching payment rejected",
      message: `Your ${subscription.plan.name} payment was rejected: ${parsed.data.reason}`,
      href: "/app/coaching",
    });
  });
  refresh();
  return { ok: true };
}

const availabilitySchema = z.object({ weekday: z.coerce.number().int().min(0).max(6), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), isActive: z.boolean().optional() }).refine((value) => value.startTime <= value.endTime, { message: "End time cannot be before start time.", path: ["endTime"] });

const weeklyAvailabilitySchema = z.object({
  schedule: z.array(z.object({
    weekday: z.number().int().min(0).max(6),
    isActive: z.boolean(),
    times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)),
  })).length(7).refine((days) => new Set(days.map((day) => day.weekday)).size === 7, { message: "Include each weekday exactly once." }),
});

export async function saveCoachingAvailability(id: string | null, input: unknown): Promise<CoachingActionResult> {
  await requireAdmin();
  const parsed = availabilitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  const overlapping = await prisma.coachingAvailability.findFirst({
    where: {
      ...(id ? { id: { not: id } } : {}),
      weekday: parsed.data.weekday,
      isActive: true,
      startTime: { lt: parsed.data.endTime },
      endTime: { gt: parsed.data.startTime },
    },
  });
  if (overlapping) return { ok: false, error: "This time range overlaps another availability." };

  const data = { ...parsed.data, isActive: parsed.data.isActive ?? true };
  if (id) await prisma.coachingAvailability.update({ where: { id }, data });
  else await prisma.coachingAvailability.create({ data });
  refresh();
  return { ok: true };
}

export async function saveWeeklyCoachingAvailability(input: unknown): Promise<CoachingActionResult> {
  await requireAdmin();
  const parsed = weeklyAvailabilitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors, error: parsed.error.issues[0]?.message };

  await prisma.$transaction(async (transaction) => {
    await transaction.coachingAvailability.deleteMany({});
    const records = parsed.data.schedule.flatMap((day) => {
      if (!day.isActive) return [];
      const uniqueTimes = [...new Set(day.times)].sort();
      return uniqueTimes.map((time) => ({ weekday: day.weekday, startTime: time, endTime: time, isActive: true }));
    });
    if (records.length) await transaction.coachingAvailability.createMany({ data: records, skipDuplicates: true });
  });
  refresh();
  return { ok: true };
}

export async function deleteCoachingAvailability(id: string): Promise<CoachingActionResult> {
  await requireAdmin();
  await prisma.coachingAvailability.delete({ where: { id } });
  refresh();
  return { ok: true };
}

const bookingSchema = z.object({ subscriptionId: z.string().min(1).max(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), notes: z.string().trim().max(1000).optional() }).refine((value) => value.startTime <= value.endTime, { message: "End time cannot be before start time.", path: ["endTime"] });

const scheduleSchema = z.object({
  subscriptionId: z.string().min(1).max(40),
  selections: z.array(z.object({ weekday: z.number().int().min(0).max(6), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })).min(1).max(7),
});

export async function confirmCoachingSchedule(input: unknown): Promise<CoachingActionResult> {
  const customer = await requireCustomer();
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors, error: parsed.error.issues[0]?.message };

  try {
    await prisma.$transaction(async (transaction) => {
      const subscription = await transaction.coachingSubscription.findFirst({
        where: { id: parsed.data.subscriptionId, userId: customer.id, status: "ACTIVE", activeUserId: customer.id, remainingSessions: { gt: 0 }, endDate: { gt: new Date() } },
        include: { plan: true },
      });
      if (!subscription) throw new Error("A valid active subscription is required.");
      const uniqueWeekdays = new Set(parsed.data.selections.map((selection) => selection.weekday));
      if (uniqueWeekdays.size !== parsed.data.selections.length) throw new Error("Select a different day for each coaching session.");
      if (parsed.data.selections.length !== subscription.plan.sessionsPerWeek) throw new Error(`Select exactly ${subscription.plan.sessionsPerWeek} coaching day(s).`);

      const requiredCredits = subscription.plan.monthlySessionCredits;
      if (subscription.remainingSessions < requiredCredits) throw new Error("There are not enough monthly credits to confirm this schedule.");

      const sessions: Array<{ date: Date; startTime: string; endTime: string }> = [];
      const today = new Date();
      for (const selection of parsed.data.selections) {
        const availability = await transaction.coachingAvailability.findFirst({ where: { weekday: selection.weekday, isActive: true, startTime: selection.startTime, endTime: selection.startTime } });
        if (!availability) throw new Error(`The selected ${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][selection.weekday]} time is no longer available.`);
        for (let occurrence = 0; occurrence < 4; occurrence++) {
          const date = new Date(today);
          date.setUTCHours(0, 0, 0, 0);
          const daysUntil = (selection.weekday - date.getUTCDay() + 7) % 7;
          date.setUTCDate(date.getUTCDate() + daysUntil + occurrence * 7);
          const slotTime = new Date(`${date.toISOString().slice(0, 10)}T${selection.startTime}:00.000Z`);
          if (slotTime.getTime() < Date.now() + 48 * 60 * 60 * 1000) {
            date.setUTCDate(date.getUTCDate() + 7);
          }
          const finalSlot = new Date(`${date.toISOString().slice(0, 10)}T${selection.startTime}:00.000Z`);
          if (finalSlot.getTime() < Date.now() + 48 * 60 * 60 * 1000) throw new Error("Choose a time at least 48 hours in advance.");
          sessions.push({ date, startTime: selection.startTime, endTime: selection.startTime });
        }
      }

      for (const session of sessions) {
        const conflict = await transaction.coachingSession.findFirst({ where: { date: session.date, startTime: session.startTime, status: { in: ["SCHEDULED", "COMPLETED"] } } });
        if (conflict) throw new Error(`The ${session.startTime} slot is already booked.`);
      }

      await transaction.coachingSession.createMany({
        data: sessions.map((session) => ({ subscriptionId: subscription.id, userId: customer.id, date: session.date, startTime: session.startTime, endTime: session.endTime, status: "SCHEDULED", creditDeducted: true, notes: "Recurring weekly coaching schedule" })),
      });
      await transaction.coachingSubscription.update({ where: { id: subscription.id }, data: { usedSessions: { increment: requiredCredits }, remainingSessions: { decrement: requiredCredits } } });
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Schedule confirmation failed." };
  }
  refresh();
  return { ok: true };
}

export async function bookCoachingSession(input: unknown): Promise<CoachingActionResult> {
  const customer = await requireCustomer();
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  try {
    await prisma.$transaction(async (transaction) => {
      const date = new Date(`${parsed.data.date}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== parsed.data.date) throw new Error("Invalid booking date.");
      const slotDateTime = new Date(`${parsed.data.date}T${parsed.data.startTime}:00.000Z`);
      if (slotDateTime.getTime() < Date.now() + 48 * 60 * 60 * 1000) throw new Error("Coaching sessions must be booked at least 48 hours in advance.");

      const subscription = await transaction.coachingSubscription.findFirst({
        where: { id: parsed.data.subscriptionId, userId: customer.id, status: "ACTIVE", activeUserId: customer.id, remainingSessions: { gt: 0 }, endDate: { gt: new Date() } },
        include: { plan: true },
      });
      if (!subscription) throw new Error("A valid active subscription with remaining credits is required.");

      const availability = await transaction.coachingAvailability.findFirst({ where: { weekday: date.getUTCDay(), isActive: true, startTime: parsed.data.startTime, endTime: parsed.data.startTime } });
      if (!availability) throw new Error("This slot is outside the available coaching schedule.");

      const conflict = await transaction.coachingSession.findFirst({ where: { date, startTime: parsed.data.startTime, status: { in: ["SCHEDULED", "COMPLETED"] } } });
      if (conflict) throw new Error("This coaching slot was just booked.");

      const weekStart = new Date(date);
      weekStart.setUTCDate(date.getUTCDate() - date.getUTCDay());
      const weekEnd = addDays(weekStart, 7);
      const weeklyCount = await transaction.coachingSession.count({ where: { subscriptionId: subscription.id, status: "SCHEDULED", date: { gte: weekStart, lt: weekEnd } } });
      if (weeklyCount >= subscription.plan.sessionsPerWeek) throw new Error(`This plan allows ${subscription.plan.sessionsPerWeek} coaching session(s) per week.`);

      await transaction.coachingSession.create({ data: { subscriptionId: subscription.id, userId: customer.id, date, startTime: parsed.data.startTime, endTime: parsed.data.endTime, status: "SCHEDULED", creditDeducted: true, notes: parsed.data.notes || null } });
      await transaction.coachingSubscription.update({ where: { id: subscription.id }, data: { usedSessions: { increment: 1 }, remainingSessions: { decrement: 1 } } });
      await createAdminNotification(transaction, { customerId: null, type: "COACHING_SESSION_BOOKED", title: "New coaching booking", message: `${customer.name} booked coaching for ${parsed.data.date} at ${parsed.data.startTime}.`, href: "/dashboard/coaching" });
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Booking failed." };
  }
  refresh();
  return { ok: true };
}

export async function cancelCoachingSession(sessionId: string, asAdmin = false): Promise<CoachingActionResult> {
  const customer = asAdmin ? null : await requireCustomer();
  if (asAdmin) await requireAdmin();

  try {
    await prisma.$transaction(async (transaction) => {
      const session = await transaction.coachingSession.findUnique({ where: { id: sessionId }, include: { subscription: true } });
      if (!session || session.status !== "SCHEDULED") throw new Error("Only scheduled sessions can be cancelled.");
      if (customer && session.userId !== customer.id) throw new Error("You cannot cancel this session.");

      await transaction.coachingSession.update({ where: { id: sessionId }, data: { status: "CANCELLED" } });
      if (session.creditDeducted) await transaction.coachingSubscription.update({ where: { id: session.subscriptionId }, data: { usedSessions: { decrement: 1 }, remainingSessions: { increment: 1 } } });
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Cancellation failed." };
  }
  refresh();
  return { ok: true };
}

const rescheduleSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), meetingUrl: z.string().trim().url().optional(), notes: z.string().trim().max(1000).optional() }).refine((value) => value.startTime < value.endTime, { message: "End time must be after start time.", path: ["endTime"] });

export async function rescheduleCoachingSession(sessionId: string, input: unknown, asAdmin = false): Promise<CoachingActionResult> {
  const customer = asAdmin ? null : await requireCustomer();
  if (asAdmin) await requireAdmin();
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors };

  try {
    await prisma.$transaction(async (transaction) => {
      const session = await transaction.coachingSession.findUnique({ where: { id: sessionId } });
      if (!session || session.status !== "SCHEDULED") throw new Error("Only scheduled sessions can be rescheduled.");
      if (customer && session.userId !== customer.id) throw new Error("You cannot reschedule this session.");
      const date = new Date(`${parsed.data.date}T00:00:00.000Z`);
      const slotDateTime = new Date(`${parsed.data.date}T${parsed.data.startTime}:00.000Z`);
      if (slotDateTime.getTime() < Date.now() + 48 * 60 * 60 * 1000) throw new Error("Coaching sessions must be rescheduled at least 48 hours in advance.");
      const availability = await transaction.coachingAvailability.findFirst({ where: { weekday: date.getUTCDay(), isActive: true, startTime: parsed.data.startTime, endTime: parsed.data.startTime } });
      if (!availability) throw new Error("The selected slot is outside availability.");
      const conflict = await transaction.coachingSession.findFirst({ where: { id: { not: sessionId }, date, startTime: parsed.data.startTime, status: { in: ["SCHEDULED", "COMPLETED"] } } });
      if (conflict) throw new Error("The selected slot is already booked.");
      await transaction.coachingSession.update({ where: { id: sessionId }, data: { date, startTime: parsed.data.startTime, endTime: parsed.data.endTime, meetingUrl: parsed.data.meetingUrl || null, notes: parsed.data.notes || null } });
      await createAdminNotification(transaction, { customerId: session.userId, type: "COACHING_SESSION_RESCHEDULED", title: "Coaching session rescheduled", message: `Your coaching session moved to ${parsed.data.date} at ${parsed.data.startTime}.`, href: "/app/coaching" });
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Rescheduling failed." };
  }
  refresh();
  return { ok: true };
}

export async function updateCoachingSessionStatus(sessionId: string, status: CoachingSessionStatus, meetingUrl?: string, notes?: string): Promise<CoachingActionResult> {
  await requireAdmin();
  if (!(["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"] as CoachingSessionStatus[]).includes(status)) return { ok: false, error: "Invalid session status." };

  await prisma.$transaction(async (transaction) => {
    const session = await transaction.coachingSession.findUnique({ where: { id: sessionId }, include: { subscription: true } });
    if (!session) throw new Error("Session not found.");
    if (status === "CANCELLED" && session.status === "SCHEDULED" && session.creditDeducted) {
      await transaction.coachingSubscription.update({ where: { id: session.subscriptionId }, data: { usedSessions: { decrement: 1 }, remainingSessions: { increment: 1 } } });
    }
    await transaction.coachingSession.update({ where: { id: sessionId }, data: { status, meetingUrl: meetingUrl?.trim() || null, notes: notes?.trim() || null } });
    await createAdminNotification(transaction, {
      customerId: session.userId,
      type: `COACHING_SESSION_${status}`,
      title: status === "COMPLETED" ? "Coaching session completed" : status === "CANCELLED" ? "Coaching session cancelled" : status === "NO_SHOW" ? "Coaching session marked as no-show" : "Coaching session scheduled",
      message: `Your coaching session on ${session.date} at ${session.startTime} is now ${status.toLowerCase().replace("_", " ")}.`,
      href: "/app/coaching",
      metadata: { sessionId },
    });
  });
  refresh();
  return { ok: true };
}

export async function expireCoachingSubscriptions(): Promise<CoachingActionResult> {
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    const expired = await transaction.coachingSubscription.findMany({ where: { status: "ACTIVE", OR: [{ endDate: { lte: now } }, { endDate: null }] }, select: { id: true, userId: true, plan: { select: { name: true } } } });
    if (!expired.length) return;
    await transaction.coachingSubscription.updateMany({ where: { id: { in: expired.map((subscription) => subscription.id) } }, data: { status: "EXPIRED", activeUserId: null } });
    await Promise.all(expired.map((subscription) => createAdminNotification(transaction, { customerId: subscription.userId, type: "COACHING_SUBSCRIPTION_EXPIRED", title: "Coaching subscription expired", message: `Your ${subscription.plan.name} subscription has expired.`, href: "/app/coaching" })));
  });
  refresh();
  return { ok: true };
}
