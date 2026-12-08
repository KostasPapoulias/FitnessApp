-- Weightlifting (mobile-first): lift metadata on exercises, the per-set
-- weightlifting detail, hand-entered records and the athlete's experience.
--
-- Hand-written from `prisma migrate diff`, keeping only this feature's changes.
-- The same diff also listed indexes and an Exercise name constraint that are
-- in schema.prisma but were never migrated; they are deliberately not part of
-- this migration.

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN     "liftBase" TEXT,
ADD COLUMN     "liftStyle" TEXT;

-- CreateTable
CREATE TABLE "SetLift" (
    "setId" TEXT NOT NULL,
    "madeReps" INTEGER NOT NULL,
    "start" TEXT,
    "receive" TEXT,

    CONSTRAINT "SetLift_pkey" PRIMARY KEY ("setId")
);

-- CreateTable
CREATE TABLE "LiftRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT '',
    "reps" INTEGER NOT NULL DEFAULT 1,
    "weight" DOUBLE PRECISION NOT NULL,
    "achievedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiftRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeightliftingProfile" (
    "userId" TEXT NOT NULL,
    "experience" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeightliftingProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "LiftRecord_userId_exerciseId_variant_reps_key" ON "LiftRecord"("userId", "exerciseId", "variant", "reps");

-- AddForeignKey
ALTER TABLE "SetLift" ADD CONSTRAINT "SetLift_setId_fkey" FOREIGN KEY ("setId") REFERENCES "WorkoutSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftRecord" ADD CONSTRAINT "LiftRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftRecord" ADD CONSTRAINT "LiftRecord_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightliftingProfile" ADD CONSTRAINT "WeightliftingProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
