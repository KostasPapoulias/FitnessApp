import crypto from 'crypto'
import bcrypt from 'bcrypt'
import prisma from '../lib/prisma'
import { JWT_SECRET } from '../lib/env'
import { isMailConfigured, passwordResetMail, sendMail } from '../lib/mailer'
import { revokeAllTokens } from './token-version.service'
import type { Locale } from '../lib/locale'

/**
 * Forgotten-password recovery by an emailed 6-digit code, typed into the app
 * with the new password. A code (not a link) because the mobile app has no
 * web page to land on, and a code works from any mail client.
 *
 * A 6-digit code is guessable where a 256-bit link token was not, so:
 * - it is checked together with the email, never on its own;
 * - every wrong code counts against all of that account's live codes, and a
 *   code stops working after MAX_ATTEMPTS (plus the per-IP rate limit);
 * - it lives CODE_TTL_MINUTES;
 * - it is stored as an HMAC keyed by the server secret, so a leaked table
 *   can't be brute-forced offline.
 */

export const CODE_TTL_MINUTES = 15

/** Wrong codes per live code before it stops working */
export const MAX_ATTEMPTS = 5

/** Live requests allowed per account before further ones are refused. */
const MAX_ACTIVE_PER_USER = 3

/** Six digits, uniformly random (crypto.randomInt has no modulo bias) */
export const generateCode = (): string => crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')

/** The stored form of a code: salted with the row's id, keyed by the server secret */
export const hashCode = (rowId: string, code: string): string =>
  crypto.createHmac('sha256', JWT_SECRET).update(`${rowId}:${code}`).digest('hex')

/** Constant-time comparison, so response timing reveals nothing about the code */
export const codeMatches = (rowId: string, code: string, storedHash: string): boolean => {
  const a = Buffer.from(hashCode(rowId, code), 'hex')
  const b = Buffer.from(storedHash, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** What a user may type: six digits, spaces ignored ("123 456" from some mail apps) */
export const normalizeCode = (input: unknown): string | null => {
  if (typeof input !== 'string') return null
  const code = input.replace(/\s+/g, '')
  return /^\d{6}$/.test(code) ? code : null
}

/** Codes that can still be used: not used, not expired, not out of attempts */
const liveCodes = (userId: string) => ({
  userId,
  usedAt: null,
  expiresAt: { gt: new Date() },
  attempts: { lt: MAX_ATTEMPTS },
})

export const requestPasswordReset = async (
  email: string,
  { requestIp, locale = 'en' }: { requestIp?: string; locale?: Locale } = {}
): Promise<void> => {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true },
  })

  // Unknown address: return silently so the endpoint cannot reveal who has an account
  if (!user) return

  const active = await prisma.passwordResetToken.count({ where: liveCodes(user.id) })
  // Per-account cap on top of the per-IP rate limit
  if (active >= MAX_ACTIVE_PER_USER) return

  // The id is made here, so the code's hash can be salted with it
  const id = crypto.randomUUID()
  const code = generateCode()

  await prisma.passwordResetToken.create({
    data: {
      id,
      userId: user.id,
      tokenHash: hashCode(id, code),
      expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
      requestIp: requestIp ?? null,
    },
  })

  await sendMail(passwordResetMail(user.email, code, CODE_TTL_MINUTES, locale))
}

export class ResetError extends Error {}

/** One message for every failure (unknown email, wrong, expired or used code), so attackers learn nothing */
export const RESET_REJECTION = 'That code is wrong or has expired. Request a new one.'

export const completePasswordReset = async (
  email: string,
  code: string,
  newPassword: string
): Promise<void> => {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (!user) throw new ResetError(RESET_REJECTION)

  const rows = await prisma.passwordResetToken.findMany({
    where: liveCodes(user.id),
    select: { id: true, tokenHash: true },
  })
  const match = rows.find((row) => codeMatches(row.id, code, row.tokenHash))

  if (!match) {
    // A wrong guess uses up an attempt on every live code of the account
    if (rows.length) {
      await prisma.passwordResetToken.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { attempts: { increment: 1 } },
      })
    }
    throw new ResetError(RESET_REJECTION)
  }

  const passwordHash = await bcrypt.hash(newPassword, 10)

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: passwordHash },
    }),
    // Every outstanding code for the account is marked used (kept, so reuse is detectable)
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ])

  // Sign out every existing session
  await revokeAllTokens(user.id)
}

export { isMailConfigured }
