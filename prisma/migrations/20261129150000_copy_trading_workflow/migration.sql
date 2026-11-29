ALTER TYPE "CopyTradingStatus" ADD VALUE IF NOT EXISTS 'PENDING';
ALTER TYPE "CopyTradingStatus" ADD VALUE IF NOT EXISTS 'APPROVED';

CREATE TYPE "BrokerRegistrationType" AS ENUM ('REFERRAL', 'EXISTING_BROKER');

ALTER TABLE "CopyTradingApplication"
  ADD COLUMN "tradingPlatform" TEXT NOT NULL DEFAULT 'MT5',
  ADD COLUMN "accountLogin" TEXT,
  ADD COLUMN "tradingServer" TEXT,
  ADD COLUMN "registrationType" "BrokerRegistrationType" NOT NULL DEFAULT 'EXISTING_BROKER',
  ADD COLUMN "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "rejectedAt" TIMESTAMP(3),
  ADD COLUMN "rejectionReason" TEXT,
  ADD COLUMN "verifiedBalance" DECIMAL(12,2),
  ADD COLUMN "balanceVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "balanceVerifiedById" TEXT,
  ADD COLUMN "approvedById" TEXT,
  ADD COLUMN "overrideReason" TEXT,
  ADD COLUMN "overrideById" TEXT,
  ADD COLUMN "minimumBalanceRequired" DECIMAL(12,2) NOT NULL DEFAULT 20,
  ADD COLUMN "adminNotes" TEXT;

ALTER TABLE "CopyTradingApplication"
  ALTER COLUMN "status" SET DEFAULT 'PENDING';

UPDATE "CopyTradingApplication" SET
  "status" = 'PENDING',
  "submittedAt" = "createdAt",
  "accountLogin" = "brokerLogin",
  "tradingServer" = COALESCE("serverName", "serverIp")
WHERE "status" = 'NEW';

ALTER TABLE "CopyTradingApplication"
  ADD CONSTRAINT "CopyTradingApplication_balanceVerifiedById_fkey"
    FOREIGN KEY ("balanceVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "CopyTradingApplication_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "CopyTradingApplication_overrideById_fkey"
    FOREIGN KEY ("overrideById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "CopyTradingApplication_status_submittedAt_idx" ON "CopyTradingApplication"("status", "submittedAt");
CREATE INDEX "CopyTradingApplication_customerId_status_idx" ON "CopyTradingApplication"("customerId", "status");
