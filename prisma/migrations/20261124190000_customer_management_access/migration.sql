CREATE TYPE "TradingCustomerAccountStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

ALTER TABLE "TradingCustomerAccount"
ADD COLUMN "accountStatus" "TradingCustomerAccountStatus" NOT NULL DEFAULT 'ACTIVE';

CREATE TABLE "CopyTradingRoomEntitlement" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),

  CONSTRAINT "CopyTradingRoomEntitlement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CopyTradingRoomEntitlement_customerId_roomId_key" ON "CopyTradingRoomEntitlement"("customerId", "roomId");
CREATE INDEX "CopyTradingRoomEntitlement_applicationId_revokedAt_idx" ON "CopyTradingRoomEntitlement"("applicationId", "revokedAt");

ALTER TABLE "CopyTradingRoomEntitlement"
ADD CONSTRAINT "CopyTradingRoomEntitlement_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "TradingCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CopyTradingRoomEntitlement"
ADD CONSTRAINT "CopyTradingRoomEntitlement_roomId_fkey"
FOREIGN KEY ("roomId") REFERENCES "VipRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CopyTradingRoomEntitlement"
ADD CONSTRAINT "CopyTradingRoomEntitlement_applicationId_fkey"
FOREIGN KEY ("applicationId") REFERENCES "CopyTradingApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
