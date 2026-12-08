-- Weightlifting, part 2: the full lift library (each lift's family, role,
-- preset start / receive and default percentages live in "liftMeta"), and why
-- a rep was missed.

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN "liftMeta" JSONB;

-- AlterTable
ALTER TABLE "SetLift" ADD COLUMN "missReason" TEXT;
