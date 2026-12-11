import { MessageKey } from '../i18n'
import { useAuthStore } from '../store/useAuthStore'

/**
 * What the athlete trains most (UserProfile.trainingFocus), chosen in
 * onboarding and changed in Edit profile. Same values as the backend
 * (backend/src/lib/trainingFocus.ts); null reads as 'mixed'.
 *
 * It orients the app:
 *   - the Plan tab offers its training type first, already selected;
 *   - Home shows a weightlifting card to a weightlifter;
 *   - the AI coach follows a brief for it and the hub suggests its questions.
 */
export const TRAINING_FOCUSES = ['weightlifting', 'bodybuilding', 'calisthenics', 'cardio', 'mixed'] as const
export type TrainingFocus = typeof TRAINING_FOCUSES[number]

export const focusOf = (stored: string | null | undefined): TrainingFocus =>
  (TRAINING_FOCUSES as readonly string[]).includes(stored ?? '') ? (stored as TrainingFocus) : 'mixed'

/** The signed-in athlete's focus; re-renders when it changes (after Edit profile saves, fetchMe updates the user) */
export const useTrainingFocus = (): TrainingFocus => useAuthStore((s) => focusOf(s.user?.profile?.trainingFocus))

/** Label and one-line description, as dictionary keys */
export const FOCUS_LABEL: Record<TrainingFocus, MessageKey> = {
  weightlifting: 'focus.weightlifting',
  bodybuilding: 'focus.bodybuilding',
  calisthenics: 'focus.calisthenics',
  cardio: 'focus.cardio',
  mixed: 'focus.mixed',
}
export const FOCUS_BLURB: Record<TrainingFocus, MessageKey> = {
  weightlifting: 'focus.weightliftingBlurb',
  bodybuilding: 'focus.bodybuildingBlurb',
  calisthenics: 'focus.calisthenicsBlurb',
  cardio: 'focus.cardioBlurb',
  mixed: 'focus.mixedBlurb',
}

/** The Plan tab's training type for each focus (the server's modality name) */
export const FOCUS_MODALITY: Record<TrainingFocus, string> = {
  weightlifting: 'Weightlifting',
  bodybuilding: 'Strength',
  calisthenics: 'Calisthenics',
  cardio: 'Cardio',
  mixed: 'Strength',
}
