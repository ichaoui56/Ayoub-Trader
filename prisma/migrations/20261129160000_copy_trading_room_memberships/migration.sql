ALTER TABLE "VipMembership"
  ALTER COLUMN "applicationId" DROP NOT NULL,
  ADD COLUMN "copyTradingApplicationId" TEXT;

CREATE UNIQUE INDEX "VipMembership_copyTradingApplicationId_key"
  ON "VipMembership"("copyTradingApplicationId");

ALTER TABLE "VipMembership"
  ADD CONSTRAINT "VipMembership_copyTradingApplicationId_fkey"
    FOREIGN KEY ("copyTradingApplicationId") REFERENCES "CopyTradingApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
