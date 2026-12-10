-- Weightlifting, part 5: the lifting log redesign. Per lift: how it felt, the
-- max its percentages were read against, and the complex it was part of; and
-- the athlete's dated maxes.

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN "liftFeel" TEXT;
ALTER TABLE "WorkoutExercise" ADD COLUMN "liftMax" DOUBLE PRECISION;
ALTER TABLE "WorkoutExercise" ADD COLUMN "liftComplex" JSONB;

-- CreateTable
CREATE TABLE "LiftMax" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "base" TEXT NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiftMax_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LiftMax_userId_base_date_idx" ON "LiftMax"("userId", "base", "date");

-- AddForeignKey
ALTER TABLE "LiftMax" ADD CONSTRAINT "LiftMax_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
