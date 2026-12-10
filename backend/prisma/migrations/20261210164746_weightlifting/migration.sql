/*
  Warnings:

  - A unique constraint covering the columns `[name]` on the table `Exercise` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE INDEX "AIChat_threadId_dateTime_idx" ON "AIChat"("threadId", "dateTime");

-- CreateIndex
CREATE INDEX "Biometric_userId_type_measuredAt_idx" ON "Biometric"("userId", "type", "measuredAt");

-- CreateIndex
CREATE INDEX "ChatThread_userId_idx" ON "ChatThread"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Exercise_name_key" ON "Exercise"("name");

-- CreateIndex
CREATE INDEX "MuscleFatigueLog_userId_idx" ON "MuscleFatigueLog"("userId");

-- CreateIndex
CREATE INDEX "MuscleFatigueLog_workoutSessionId_idx" ON "MuscleFatigueLog"("workoutSessionId");

-- CreateIndex
CREATE INDEX "NutritionLog_userId_logDate_idx" ON "NutritionLog"("userId", "logDate");

-- CreateIndex
CREATE INDEX "SleepLog_userId_sleepDate_idx" ON "SleepLog"("userId", "sleepDate");

-- CreateIndex
CREATE INDEX "WorkoutExercise_sessionId_idx" ON "WorkoutExercise"("sessionId");

-- CreateIndex
CREATE INDEX "WorkoutExercise_exerciseId_idx" ON "WorkoutExercise"("exerciseId");

-- CreateIndex
CREATE INDEX "WorkoutSession_userId_dateTime_idx" ON "WorkoutSession"("userId", "dateTime");

-- CreateIndex
CREATE INDEX "WorkoutSet_workoutExerciseId_idx" ON "WorkoutSet"("workoutExerciseId");
