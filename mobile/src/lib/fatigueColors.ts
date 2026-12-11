import { FatigueStatus } from '../types'

/**
 * Fatigue bands. The colours themselves are in src/theme/palette.js (they
 * differ between light and dark); read them with useThemeColors().fatigue.
 *
 * The app colours muscles from `fatigueLevel` with these bands and ignores the
 * server's own `color`, so the look can change without a backend deploy.
 * Colours are used via `style`, not className: they are runtime values, and
 * Tailwind only knows class names it can find written out in the source.
 */

/** Same thresholds as the server (readiness.service.ts), so colour and status text agree. */
export const fatigueBand = (level: number): FatigueStatus =>
  level >= 70 ? 'high' : level >= 35 ? 'moderate' : 'recovered'

/** Readiness (0–100) as a text colour class: ≥70 green, ≥40 yellow, else red. Written out so Tailwind finds the classes. */
export const readinessTone = (score: number) =>
  score >= 70 ? 'text-brand-green' : score >= 40 ? 'text-brand-yellow' : 'text-brand-red'

/** The same, as a background (a status dot) */
export const readinessDot = (score: number) =>
  score >= 70 ? 'bg-brand-green' : score >= 40 ? 'bg-brand-yellow' : 'bg-brand-red'

/** A hex colour with an alpha, e.g. withAlpha('#F0524F', 0.2) for a tinted background. */
export const withAlpha = (hex: string, alpha: number) =>
  hex + Math.round(alpha * 255).toString(16).padStart(2, '0')
