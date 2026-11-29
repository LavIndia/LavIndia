-- The PaymentLink model shipped without a migration. Written to be safe on a
-- database where the table was already created some other way.

DO $$ BEGIN
  CREATE TYPE "PaymentLinkKind" AS ENUM ('LINK', 'QR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentLinkStatus" AS ENUM ('CREATED', 'PAID', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "payment_links" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "kind" "PaymentLinkKind" NOT NULL,
    "gatewayId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" "PaymentLinkStatus" NOT NULL DEFAULT 'CREATED',
    "expiresAt" TIMESTAMP(3),
    "sentTo" TEXT,
    "createdBy" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "payment_links_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "payment_links_gatewayId_key" ON "payment_links"("gatewayId");
CREATE INDEX IF NOT EXISTS "payment_links_orderId_idx" ON "payment_links"("orderId");

DO $$ BEGIN
  ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
