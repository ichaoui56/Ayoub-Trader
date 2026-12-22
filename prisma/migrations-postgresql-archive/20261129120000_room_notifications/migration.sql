CREATE TYPE "VipNotificationKind" AS ENUM ('GENERAL', 'ROOM_TEXT', 'ROOM_IMAGE', 'ROOM_VOICE', 'ROOM_MIXED');

ALTER TABLE "TradingCustomer"
ADD COLUMN "roomNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "VipNotification"
ADD COLUMN "kind" "VipNotificationKind" NOT NULL DEFAULT 'GENERAL',
ADD COLUMN "roomSlug" TEXT;