-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "picked_up_at" TIMESTAMP(3);

-- Backfill: best available record of when existing picked-up orders were
-- picked up. These are all well past the 1-minute undo window.
UPDATE "orders" SET "picked_up_at" = "updated_at" WHERE "picked_up" = true;
