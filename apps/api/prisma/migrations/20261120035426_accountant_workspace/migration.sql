-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('DAMAGED_IN_TRANSIT', 'BILLING_CORRECTION', 'TIER_DISCOUNT', 'GATEWAY_FEE', 'PACK_CORRECTION', 'WRITE_OFF', 'OTHER');

-- CreateEnum
CREATE TYPE "AdjustmentStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RefundMethod" AS ENUM ('BANK_TRANSFER', 'CASH', 'CARD_REVERSAL');

-- CreateTable
CREATE TABLE "cash_handovers" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "deliverer_id" UUID NOT NULL,
    "received_by_id" UUID NOT NULL,
    "expected_amount" DECIMAL(12,2) NOT NULL,
    "counted_amount" DECIMAL(12,2) NOT NULL,
    "difference" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "exception_id" UUID,
    "handed_over_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_handover_lines" (
    "id" UUID NOT NULL,
    "handover_id" UUID NOT NULL,
    "cod_collection_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "cash_handover_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_adjustments" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "order_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "original_amount" DECIMAL(12,2) NOT NULL,
    "adjusted_amount" DECIMAL(12,2) NOT NULL,
    "difference" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence_ref" TEXT,
    "status" "AdjustmentStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,

    CONSTRAINT "financial_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_payments" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "order_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "return_case_id" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "RefundMethod" NOT NULL,
    "reference" TEXT NOT NULL,
    "note" TEXT,
    "paid_by_id" UUID NOT NULL,
    "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accountant_preferences" (
    "user_id" UUID NOT NULL,
    "job_title" TEXT,
    "phone" TEXT,
    "default_period" TEXT NOT NULL DEFAULT 'LAST_30',
    "page_size" INTEGER NOT NULL DEFAULT 20,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accountant_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cash_handovers_number_key" ON "cash_handovers"("number");

-- CreateIndex
CREATE INDEX "cash_handovers_deliverer_id_handed_over_at_idx" ON "cash_handovers"("deliverer_id", "handed_over_at");

-- CreateIndex
CREATE INDEX "cash_handovers_handed_over_at_idx" ON "cash_handovers"("handed_over_at");

-- CreateIndex
CREATE UNIQUE INDEX "cash_handover_lines_cod_collection_id_key" ON "cash_handover_lines"("cod_collection_id");

-- CreateIndex
CREATE UNIQUE INDEX "financial_adjustments_number_key" ON "financial_adjustments"("number");

-- CreateIndex
CREATE INDEX "financial_adjustments_status_created_at_idx" ON "financial_adjustments"("status", "created_at");

-- CreateIndex
CREATE INDEX "financial_adjustments_order_id_idx" ON "financial_adjustments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_payments_number_key" ON "refund_payments"("number");

-- CreateIndex
CREATE INDEX "refund_payments_paid_at_idx" ON "refund_payments"("paid_at");

-- CreateIndex
CREATE INDEX "refund_payments_order_id_idx" ON "refund_payments"("order_id");

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_deliverer_id_fkey" FOREIGN KEY ("deliverer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handover_lines" ADD CONSTRAINT "cash_handover_lines_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "cash_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handover_lines" ADD CONSTRAINT "cash_handover_lines_cod_collection_id_fkey" FOREIGN KEY ("cod_collection_id") REFERENCES "cod_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_adjustments" ADD CONSTRAINT "financial_adjustments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_adjustments" ADD CONSTRAINT "financial_adjustments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_adjustments" ADD CONSTRAINT "financial_adjustments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_adjustments" ADD CONSTRAINT "financial_adjustments_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_payments" ADD CONSTRAINT "refund_payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_payments" ADD CONSTRAINT "refund_payments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_payments" ADD CONSTRAINT "refund_payments_return_case_id_fkey" FOREIGN KEY ("return_case_id") REFERENCES "return_cases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_payments" ADD CONSTRAINT "refund_payments_paid_by_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accountant_preferences" ADD CONSTRAINT "accountant_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
