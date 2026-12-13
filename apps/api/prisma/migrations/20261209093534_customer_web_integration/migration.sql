-- CreateEnum
CREATE TYPE "SupportIssueCategory" AS ENUM ('DAMAGED_PRODUCT', 'MISSING_ITEMS', 'WRONG_PRODUCT', 'PRODUCT_QUALITY', 'DELIVERY_ISSUE', 'PAYMENT_INVOICE', 'OTHER');

-- CreateEnum
CREATE TYPE "SupportPriority" AS ENUM ('URGENT', 'NORMAL', 'LOW');

-- CreateEnum
CREATE TYPE "SupportCategory" AS ENUM ('PRODUCT_ENQUIRY', 'ORDER_PROBLEM', 'DELIVERY_COMPLAINT', 'CUSTOMER_VERIFICATION', 'ACCOUNT_LOGIN', 'GENERAL_QUESTION');

-- CreateEnum
CREATE TYPE "LocationSource" AS ENUM ('MANUAL', 'DEVICE_GPS', 'GEOCODED', 'STAFF_VERIFIED');

-- CreateEnum
CREATE TYPE "DeliveryTrackingState" AS ENUM ('PENDING', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "addresses" ADD COLUMN     "country_code" TEXT NOT NULL DEFAULT 'LK',
ADD COLUMN     "formatted_address" TEXT,
ADD COLUMN     "google_place_id" TEXT,
ADD COLUMN     "location_source" "LocationSource";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "ship_country" TEXT NOT NULL DEFAULT 'LK',
ADD COLUMN     "ship_formatted" TEXT,
ADD COLUMN     "ship_latitude" DECIMAL(9,6),
ADD COLUMN     "ship_longitude" DECIMAL(9,6);

-- AlterTable
ALTER TABLE "salons" ADD COLUMN     "location_source" "LocationSource",
ADD COLUMN     "location_verified_at" TIMESTAMP(3),
ADD COLUMN     "location_verified_by_id" UUID;

-- AlterTable
ALTER TABLE "support_threads" ADD COLUMN     "client_request_id" TEXT,
ADD COLUMN     "issue_category" "SupportIssueCategory",
ADD COLUMN     "issue_reason" TEXT,
ADD COLUMN     "linked_order_id" UUID;

-- CreateTable
CREATE TABLE "support_case_details" (
    "thread_id" UUID NOT NULL,
    "priority" "SupportPriority" NOT NULL DEFAULT 'NORMAL',
    "category" "SupportCategory",
    "resolution_type" TEXT,
    "resolution_summary" TEXT,
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_case_details_pkey" PRIMARY KEY ("thread_id")
);

-- CreateTable
CREATE TABLE "support_escalations" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "thread_id" UUID NOT NULL,
    "department" "RoleCode" NOT NULL,
    "priority" "SupportPriority" NOT NULL DEFAULT 'NORMAL',
    "reason" TEXT NOT NULL,
    "exception_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_reported_lines" (
    "thread_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_reported_lines_pkey" PRIMARY KEY ("thread_id","order_item_id")
);

-- CreateTable
CREATE TABLE "banner_version_extras" (
    "version_id" UUID NOT NULL,
    "cta_label" TEXT,
    "alt_text" TEXT,
    "variant_id" UUID,

    CONSTRAINT "banner_version_extras_pkey" PRIMARY KEY ("version_id")
);

-- CreateTable
CREATE TABLE "delivery_assignments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "deliverer_id" UUID NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "state" "DeliveryTrackingState" NOT NULL DEFAULT 'PENDING',
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tracking_started_at" TIMESTAMP(3),
    "tracking_stopped_at" TIMESTAMP(3),
    "stopped_reason" TEXT,
    "seal_verified_at" TIMESTAMP(3),
    "collected_at" TIMESTAMP(3),
    "return_started_at" TIMESTAMP(3),
    "return_reason" TEXT,
    "returned_at" TIMESTAMP(3),
    "return_received_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_locations" (
    "assignment_id" UUID NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "accuracy_m" DECIMAL(8,2),
    "heading_deg" DECIMAL(5,2),
    "speed_mps" DECIMAL(7,2),
    "recorded_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "delivery_locations_pkey" PRIMARY KEY ("assignment_id")
);

-- CreateIndex
CREATE INDEX "support_case_details_priority_idx" ON "support_case_details"("priority");

-- CreateIndex
CREATE UNIQUE INDEX "support_escalations_number_key" ON "support_escalations"("number");

-- CreateIndex
CREATE UNIQUE INDEX "support_escalations_exception_id_key" ON "support_escalations"("exception_id");

-- CreateIndex
CREATE INDEX "support_escalations_thread_id_created_at_idx" ON "support_escalations"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "support_escalations_department_idx" ON "support_escalations"("department");

-- CreateIndex
CREATE INDEX "support_reported_lines_order_item_id_idx" ON "support_reported_lines"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_assignments_order_id_key" ON "delivery_assignments"("order_id");

-- CreateIndex
CREATE INDEX "delivery_assignments_deliverer_id_state_idx" ON "delivery_assignments"("deliverer_id", "state");

-- CreateIndex
CREATE INDEX "delivery_assignments_state_idx" ON "delivery_assignments"("state");

-- CreateIndex
CREATE UNIQUE INDEX "support_threads_client_request_id_key" ON "support_threads"("client_request_id");

-- AddForeignKey
ALTER TABLE "salons" ADD CONSTRAINT "salons_location_verified_by_id_fkey" FOREIGN KEY ("location_verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_threads" ADD CONSTRAINT "support_threads_linked_order_id_fkey" FOREIGN KEY ("linked_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_case_details" ADD CONSTRAINT "support_case_details_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "support_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_case_details" ADD CONSTRAINT "support_case_details_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_case_details" ADD CONSTRAINT "support_case_details_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_escalations" ADD CONSTRAINT "support_escalations_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "support_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_escalations" ADD CONSTRAINT "support_escalations_exception_id_fkey" FOREIGN KEY ("exception_id") REFERENCES "business_exceptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_escalations" ADD CONSTRAINT "support_escalations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_reported_lines" ADD CONSTRAINT "support_reported_lines_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "support_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_reported_lines" ADD CONSTRAINT "support_reported_lines_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "banner_version_extras" ADD CONSTRAINT "banner_version_extras_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "banner_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "banner_version_extras" ADD CONSTRAINT "banner_version_extras_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_deliverer_id_fkey" FOREIGN KEY ("deliverer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_return_received_by_id_fkey" FOREIGN KEY ("return_received_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_locations" ADD CONSTRAINT "delivery_locations_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "delivery_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

