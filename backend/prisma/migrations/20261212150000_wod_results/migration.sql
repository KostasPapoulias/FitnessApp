-- CreateTable
CREATE TABLE "Wod" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "spec" JSONB NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WodResult" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "wodId" TEXT,
    "benchmark" TEXT,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "spec" JSONB NOT NULL,
    "mode" TEXT NOT NULL,
    "scaled" BOOLEAN NOT NULL DEFAULT false,
    "feel" TEXT,
    "timeSec" INTEGER,
    "rounds" INTEGER,
    "reps" INTEGER,
    "finished" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WodResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Wod_userId_updatedAt_idx" ON "Wod"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WodResult_sessionId_key" ON "WodResult"("sessionId");

-- CreateIndex
CREATE INDEX "WodResult_userId_createdAt_idx" ON "WodResult"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "WodResult_userId_wodId_idx" ON "WodResult"("userId", "wodId");

-- CreateIndex
CREATE INDEX "WodResult_userId_benchmark_idx" ON "WodResult"("userId", "benchmark");

-- AddForeignKey
ALTER TABLE "Wod" ADD CONSTRAINT "Wod_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WodResult" ADD CONSTRAINT "WodResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WodResult" ADD CONSTRAINT "WodResult_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkoutSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WodResult" ADD CONSTRAINT "WodResult_wodId_fkey" FOREIGN KEY ("wodId") REFERENCES "Wod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

