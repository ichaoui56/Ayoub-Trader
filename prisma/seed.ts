import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { MembershipStatus, PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

async function seed() {
  const adminUsername = (process.env.TRANSFER_ADMIN_USERNAME ?? "admin").trim().toLowerCase();
  const adminEmail = (process.env.TRANSFER_ADMIN_EMAIL ?? `${adminUsername}@example.invalid`).trim().toLowerCase();
  const adminPhone = (process.env.TRANSFER_ADMIN_PHONE ?? "+10000000000").trim();
  const adminPassword = process.env.TRANSFER_ADMIN_PASSWORD;
  if (adminUsername.length === 0 || adminUsername.length > 100) {
    throw new Error("TRANSFER_ADMIN_USERNAME must be between 1 and 100 characters.");
  }
  if (adminPassword && adminPassword.length < 8) {
    throw new Error("TRANSFER_ADMIN_PASSWORD must be at least 8 characters.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error("TRANSFER_ADMIN_EMAIL must be a valid email address.");
  }
  if (!/^\+[1-9]\d{7,14}$/.test(adminPhone)) throw new Error("TRANSFER_ADMIN_PHONE must use E.164 format.");
  const adminPasswordHash = adminPassword ? await hashPassword(adminPassword) : null;

  const demoPassword = process.env.VIP_DEMO_PASSWORD ?? "TraderDemo123!";
  if (demoPassword.length < 10) {
    throw new Error("VIP_DEMO_PASSWORD must be at least 10 characters.");
  }
  const demoPasswordHash = await hashPassword(demoPassword);

  await prisma.$transaction(async (transaction) => {
    if (adminPasswordHash) {
      await transaction.user.upsert({
        where: { username: adminUsername },
        update: { passwordHash: adminPasswordHash, email: adminEmail, phone: adminPhone, role: UserRole.ADMIN, isActive: true },
        create: { username: adminUsername, email: adminEmail, phone: adminPhone, firstName: "Dashboard", lastName: "Admin", passwordHash: adminPasswordHash, role: UserRole.ADMIN },
      });
    }
    for (const room of [
      { slug: "vip", name: "VIP Room", description: "Private market analysis and member updates." },
      { slug: "pro", name: "Pro Room", description: "Structured trading ideas for Pro members." },
      { slug: "standard", name: "Standard Room", description: "Market education and community updates." },
    ]) {
      await transaction.room.upsert({
        where: { slug: room.slug },
        create: { ...room, isPublished: true },
        update: {},
      });
    }

    const demoTraders = [
      { firstName: "Adam", lastName: "El Mansouri", phone: "+212600000001", email: "adam.trader@example.com", username: "adam.trader", roomSlug: "vip" },
      { firstName: "Sara", lastName: "Benali", phone: "+212600000002", email: "sara.trader@example.com", username: "sara.trader", roomSlug: "pro" },
      { firstName: "Yassine", lastName: "Amrani", phone: "+212600000003", email: "yassine.trader@example.com", username: "yassine.trader", roomSlug: "standard" },
    ];

    for (const trader of demoTraders) {
      const customer = await transaction.user.upsert({
        where: { username: trader.username },
        create: { role: UserRole.CUSTOMER, username: trader.username, email: trader.email, phone: trader.phone, firstName: trader.firstName, lastName: trader.lastName, passwordHash: demoPasswordHash },
        update: { email: trader.email, phone: trader.phone, firstName: trader.firstName, lastName: trader.lastName, passwordHash: demoPasswordHash, isActive: true },
        select: { id: true },
      });
      const startsAt = new Date();
      const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
      const activeMembership = await transaction.membership.findFirst({ where: { userId: customer.id, status: MembershipStatus.ACTIVE, expiresAt: { gt: startsAt } }, orderBy: { expiresAt: "desc" } });
      if (!activeMembership) {
        await transaction.membership.create({ data: { userId: customer.id, status: MembershipStatus.ACTIVE, startsAt, expiresAt } });
      }
      const room = await transaction.room.findUnique({ where: { slug: trader.roomSlug } });
      if (room) {
        await transaction.roomAccess.upsert({
          where: { userId_roomId: { userId: customer.id, roomId: room.id } },
          create: { userId: customer.id, roomId: room.id },
          update: {},
        });
      }
    }
  }, { timeout: 15_000 });

  const [adminCount, demoCustomerCount] = await Promise.all([
    prisma.user.count({ where: { username: adminUsername, role: UserRole.ADMIN } }),
    prisma.user.count({ where: { username: { in: ["adam.trader", "sara.trader", "yassine.trader"] }, role: UserRole.CUSTOMER } }),
  ]);

  console.log("Database seed complete (existing records preserved):");
  console.log(`Demo trading customers: ${demoCustomerCount}`);
  console.log(`Admin user: ${adminCount ? "present" : adminPasswordHash ? "not seeded" : "skipped (set TRANSFER_ADMIN_PASSWORD to seed)"}`);
}

seed()
  .catch((error: unknown) => {
    console.error("Database seed failed.", error instanceof Error ? error.message : "Unknown error.");
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });