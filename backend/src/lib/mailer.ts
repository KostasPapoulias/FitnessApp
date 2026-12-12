/**
 * Outbound email via Resend's HTTP API. Optional: without RESEND_API_KEY the
 * features that need mail refuse with a clear error instead of pretending.
 */

import type { Locale } from './locale'

const RESEND_ENDPOINT = 'https://api.resend.com/emails'

const apiKey = process.env.RESEND_API_KEY?.trim()
const from = process.env.MAIL_FROM?.trim() || 'SomaTrack <onboarding@resend.dev>'

export const isMailConfigured = Boolean(apiKey)

export interface Mail {
  to: string
  subject: string
  html: string
  text: string
}

export class MailError extends Error {}

export const sendMail = async (mail: Mail): Promise<void> => {
  if (!apiKey) {
    throw new MailError('Mail is not configured. Set RESEND_API_KEY.')
  }

  // Bounded so a hung provider cannot hold the request open
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        // A text part alongside the HTML improves spam scoring
        text: mail.text,
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new MailError(`Resend rejected the message (${response.status}): ${detail.slice(0, 200)}`)
    }
  } catch (error) {
    if (error instanceof MailError) throw error
    throw new MailError(
      error instanceof Error && error.name === 'AbortError'
        ? 'Mail provider timed out.'
        : `Mail provider unreachable: ${(error as Error).message}`
    )
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * The password reset email: a 6-digit code to type into the app. Plain and
 * short; the code is large and spaced so it reads at a glance, and it sits on
 * its own line in the text version so mail apps can offer to copy it.
 */
export const passwordResetMail = (
  to: string, code: string, ttlMinutes: number, locale: Locale = 'en'
): Mail => {
  const c = locale === 'el' ? RESET_COPY.el : RESET_COPY.en
  return {
    to,
    subject: c.subject,
    text: [c.intro, '', c.codeLine(ttlMinutes), '', code, '', c.ignore].join('\n'),
    html: `
    <div${locale === 'el' ? ' lang="el"' : ''} style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
                max-width:480px;margin:0 auto;padding:24px;color:#111">
      <h1 style="font-size:20px;margin:0 0 16px">${c.heading}</h1>
      <p style="font-size:14px;line-height:1.6;margin:0 0 20px">${c.intro} ${c.codeLine(ttlMinutes)}</p>
      <p style="margin:0 0 20px;font-size:32px;font-weight:700;letter-spacing:8px;
                font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${code}</p>
      <p style="font-size:12px;line-height:1.6;color:#555;margin:0">${c.ignore}</p>
    </div>
  `.trim(),
  }
}

const RESET_COPY = {
  en: {
    subject: 'Your SomaTrack reset code',
    heading: 'Reset your password',
    intro: 'Someone asked to reset the password for your SomaTrack account.',
    codeLine: (ttl: number) => `Enter this code in the app with your new password. It expires in ${ttl} minutes and works once.`,
    ignore: 'If this was not you, ignore this email — your password has not changed.',
  },
  el: {
    subject: 'Ο κωδικός επαναφοράς σου για το SomaTrack',
    heading: 'Επαναφορά κωδικού',
    intro: 'Κάποιος ζήτησε επαναφορά του κωδικού για τον λογαριασμό σου στο SomaTrack.',
    codeLine: (ttl: number) => `Γράψε αυτόν τον κωδικό στην εφαρμογή μαζί με τον νέο σου κωδικό πρόσβασης. Λήγει σε ${ttl} λεπτά και ισχύει μία φορά.`,
    ignore: 'Αν δεν ήσουν εσύ, αγνόησε αυτό το email — ο κωδικός σου δεν έχει αλλάξει.',
  },
}
