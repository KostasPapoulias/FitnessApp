-- Password reset by emailed code: wrong guesses are counted, and a code
-- stops working after a few (see services/password-reset.service.ts)
ALTER TABLE "PasswordResetToken" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
