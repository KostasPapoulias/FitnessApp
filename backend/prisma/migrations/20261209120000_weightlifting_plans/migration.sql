-- Weightlifting, part 3: saved plans keep each set's % of the max and, per
-- exercise, a complex's parts.

-- AlterTable
ALTER TABLE "TemplateExercise" ADD COLUMN "plan" JSONB;

-- AlterTable
ALTER TABLE "TemplateSet" ADD COLUMN "percent" DOUBLE PRECISION;
