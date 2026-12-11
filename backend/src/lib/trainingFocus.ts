/**
 * What the athlete trains most. It orients the app (what the Plan tab offers
 * first, what Home shows) and the AI coach (which brief it follows, which
 * movements it reaches for). Stored on UserProfile.trainingFocus; null reads
 * as 'mixed'.
 */
export const TRAINING_FOCUSES = ['weightlifting', 'bodybuilding', 'calisthenics', 'cardio', 'mixed'] as const
export type TrainingFocus = typeof TRAINING_FOCUSES[number]

export const isTrainingFocus = (v: unknown): v is TrainingFocus =>
  typeof v === 'string' && (TRAINING_FOCUSES as readonly string[]).includes(v)

/** A stored value, read safely: anything unknown is 'mixed' */
export const focusOf = (stored: string | null | undefined): TrainingFocus =>
  isTrainingFocus(stored) ? stored : 'mixed'
