CREATE TABLE "VipRoomReadState" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "VipRoomReadState_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VipRoomReadState_customerId_roomId_key" ON "VipRoomReadState"("customerId", "roomId");
CREATE INDEX "VipRoomReadState_roomId_lastReadAt_idx" ON "VipRoomReadState"("roomId", "lastReadAt");

ALTER TABLE "VipRoomReadState"
ADD CONSTRAINT "VipRoomReadState_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "TradingCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VipRoomReadState"
ADD CONSTRAINT "VipRoomReadState_roomId_fkey"
FOREIGN KEY ("roomId") REFERENCES "VipRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;