-- Weightlifting, part 4: the athlete's own cue per lift.

-- CreateTable
CREATE TABLE "LiftCue" (
    "userId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "cue" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiftCue_pkey" PRIMARY KEY ("userId","exerciseId")
);

-- AddForeignKey
ALTER TABLE "LiftCue" ADD CONSTRAINT "LiftCue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftCue" ADD CONSTRAINT "LiftCue_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;
