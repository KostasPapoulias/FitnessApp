import { useEffect, useRef } from 'react'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle } from 'react-native-svg'
import { useNow } from '../../hooks/useNow'
import { useT } from '../../i18n'
import { hapticCountdownTick, hapticRestComplete } from '../../lib/restAlert'
import { liftName, nextLiftLoad, percentOf } from '../../lib/weightlifting'
import { BOUNDS, clamp, fmtTime, nextLoad, nextPosition, rpeColor } from '../../lib/workout'
import { useSessionPrefsStore } from '../../store/useSessionPrefsStore'
import { useWorkoutStore } from '../../store/useWorkoutStore'
import { useThemeColors } from '../../theme/useThemeColors'
import { NumberInput } from './NumberInput'
import { StepButton } from './Stepper'

/**
 * The rest between sets: a countdown ring, ±time, and the next set's numbers
 * to adjust while you breathe.
 *
 * The countdown itself is the store's `rest` (a deadline). This component only
 * draws it, so leaving the app, locking the phone or a crash doesn't lose it.
 *
 * Two modes:
 * - countdown (strength): counts down; at zero it calls `onDone` once and the
 *   parent buzzes and moves on.
 * - guide (weightlifting): counts UP from the end of the set, fills the ring
 *   toward the suggested rest, buzzes once when it's reached, and never moves
 *   on by itself. Lifters go when they're ready, not when a clock says so.
 */
export function RestTimer({
  loggedLine, workoutTime, onDone, onSkip, mode = 'countdown',
}: {
  /** "✓ Set 2 logged · 8 reps @ 60kg · RPE 8" */
  loggedLine: string
  workoutTime: string
  onDone: () => void
  onSkip: () => void
  mode?: 'countdown' | 'guide'
}) {
  const { t } = useT()
  const colors = useThemeColors()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const haptic = useSessionPrefsStore((s) => s.haptic)
  const rest = useWorkoutStore((s) => s.rest)
  const exerciseName = useWorkoutStore((s) => {
    const ex = s.selectedExercises[s.currentExerciseIndex]?.exercise
    return ex ? liftName(ex) : ''
  })
  const { pauseRest, resumeRest, adjustRest } = useWorkoutStore.getState()
  // 4 updates a second: smooth enough for the ring, cheap enough for the battery
  const now = useNow(250)

  const paused = rest?.pausedLeftMs != null
  const leftMs = rest ? (paused ? rest.pausedLeftMs! : rest.endsAt - now) : 0
  const remaining = Math.max(0, Math.ceil(leftMs / 1000))
  const guide = mode === 'guide'
  const finished = !guide && rest != null && !paused && leftMs <= 0
  // Guide mode: time since the set, and whether the suggested rest has passed
  const elapsed = rest ? Math.max(0, rest.targetSeconds - leftMs / 1000) : 0
  const reached = guide && rest != null && leftMs <= 0

  // Fire onDone once per rest. A ref, so the latest callback is used without
  // re-running the effect when the parent re-renders.
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  })
  useEffect(() => {
    if (finished) onDoneRef.current()
  }, [finished])

  // Guide mode: one buzz when the suggested rest is reached
  useEffect(() => {
    if (reached && haptic) void hapticRestComplete()
  }, [reached, haptic])

  // A light tap on each of the last three seconds of a countdown
  const lastTick = useRef<number | null>(null)
  useEffect(() => {
    if (!guide && !paused && remaining > 0 && remaining <= 3 && lastTick.current !== remaining) {
      lastTick.current = remaining
      if (haptic) void hapticCountdownTick()
    }
  }, [remaining, paused, haptic, guide])

  // ── ring ──
  const size = Math.min(260, width - 120)
  const stroke = 14
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const target = rest?.targetSeconds ?? 1
  // Countdown: the ring empties. Guide: it fills toward the suggestion
  const fraction = guide
    ? Math.min(1, elapsed / target)
    : Math.min(1, Math.max(0, leftMs / 1000 / target))

  return (
    <KeyboardAwareScrollView
      bottomOffset={60}
      keyboardShouldPersistTaps="handled"
      className="flex-1 bg-dark-900"
      contentContainerClassName="px-5"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 90 }}
    >
      <View className="flex-row items-start justify-between border-b border-dark-600 pb-3.5">
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-xl font-extrabold text-dark-100">{exerciseName}</Text>
          <Text className="mt-1 text-[12.5px] text-brand-green">{loggedLine}</Text>
        </View>
        <View className="ml-3 items-end">
          <Text className="text-xs text-dark-300">{t('rest.workout')}</Text>
          <Text className="mt-0.5 text-xl font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
            {workoutTime}
          </Text>
        </View>
      </View>

      {/* The ring: a full grey circle, and a teal one drawn as a shrinking dash */}
      <View className="mt-5 items-center">
        <View style={{ width: size, height: size }}>
          <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={colors.neutral[700]} strokeWidth={stroke} />
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={colors.teal}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - fraction)}
            />
          </Svg>
          <View className="absolute inset-0 items-center justify-center">
            {guide ? (
              <>
                <Text className="text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('rest.guideTitle')}</Text>
                <Text className="text-[56px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                  {fmtTime(elapsed)}
                </Text>
                <Text className={`text-[14px] ${reached ? 'font-bold text-brand-teal' : 'text-dark-300'}`}>
                  {reached ? t('rest.guideReady') : t('rest.guideSuggested', { time: fmtTime(target) })}
                </Text>
              </>
            ) : (
              <>
                <Text className="text-[68px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                  {remaining}
                </Text>
                <Text className={`text-[15px] ${paused ? 'font-bold text-brand-yellow' : 'text-dark-300'}`}>
                  {paused ? t('rest.paused') : t('rest.seconds')}
                </Text>
              </>
            )}
          </View>
        </View>
      </View>

      {guide ? (
        <Text className="mt-3 text-center text-xs leading-relaxed text-dark-400">{t('rest.guideHint')}</Text>
      ) : (
        <Text className="mt-3 text-center text-sm text-dark-300">
          {t('rest.target')} <Text className="font-bold text-dark-100">{t('unit.seconds', { n: target })}</Text>
        </Text>
      )}

      <View className="mt-3.5 flex-row gap-2">
        {[-30, -15, 15, 30].map((d) => (
          <Pressable
            key={d}
            onPress={() => adjustRest(d)}
            className="flex-1 items-center rounded-btn border border-dark-600 bg-dark-800 py-3 active:opacity-70"
          >
            <Text className="text-sm font-bold text-dark-100">{d > 0 ? `+${d}s` : `${d}s`}</Text>
          </Pressable>
        ))}
      </View>

      <NextSetCard />

      {haptic && !guide && (
        <View className="mt-3.5 rounded-btn border border-dashed border-dark-600 px-3.5 py-3">
          <Text className="text-[12.5px] text-dark-300">{t('rest.willVibrate')}</Text>
          <Text className="mt-0.5 text-[11.5px] text-dark-400">{t('rest.willNotify')}</Text>
        </View>
      )}

      <View className="mt-4 flex-row gap-2.5">
        {/* Nothing to pause when nothing counts down */}
        {!guide && (
          <Pressable
            onPress={paused ? resumeRest : pauseRest}
            className="flex-1 items-center rounded-btn border border-dark-600 bg-dark-800 py-4 active:opacity-70"
          >
            <Text className="text-[15px] font-bold text-dark-100">{t(paused ? 'rest.resume' : 'rest.pause')}</Text>
          </Pressable>
        )}
        <Pressable onPress={onSkip} className="flex-[1.4] items-center rounded-btn bg-brand-teal py-4 active:opacity-80">
          <Text className="text-[15px] font-extrabold text-black">{t(guide ? 'rest.nextSet' : 'rest.skip')}</Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  )
}

/** The set coming up, editable now ("that felt easy, add 2.5 kg"). */
function NextSetCard() {
  const { t } = useT()
  const selected = useWorkoutStore((s) => s.selectedExercises)
  const exIdx = useWorkoutStore((s) => s.currentExerciseIndex)
  const setIdx = useWorkoutStore((s) => s.currentSetIndex)
  const updateSet = useWorkoutStore((s) => s.updateSet)

  const next = nextPosition(selected, exIdx, setIdx)
  const nextSet = next ? selected[next.exIdx].sets[next.setIdx] : null
  if (!next || !nextSet) return null
  const label = t('rest.nextLabel', { n: next.setIdx + 1, name: liftName(selected[next.exIdx].exercise) })
  const update = (patch: Parameters<typeof updateSet>[2]) => updateSet(next.exIdx, next.setIdx, patch)
  // A weightlifting lift: steps on its own grid, % instead of RPE
  const lift = selected[next.exIdx].lift
  const max = lift?.max?.weight ?? null
  const pct = lift ? percentOf(nextSet.weight, max) : null

  return (
    <View className="mt-4 rounded-card border border-dark-600 bg-dark-800 p-4">
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-[10px] tracking-widest text-dark-400">{t('rest.nextSetAdjust')}</Text>
        <Text numberOfLines={1} className="max-w-[55%] text-right text-xs text-dark-300">{label}</Text>
      </View>
      <View className="flex-row gap-1.5">
        <View className="flex-1 items-center rounded-btn border border-dark-600 bg-dark-700 px-1 py-2.5">
          <Text className="mb-1 text-[10px] tracking-wide text-dark-400">{t('plan.colReps')}</Text>
          <NumberInput
            kind="reps"
            value={nextSet.reps}
            onChange={(reps) => update({ reps })}
            accessibilityLabel={t('rest.nextSetReps')}
            className="mb-1.5 w-full text-[17px]"
          />
          <View className="flex-row gap-1.5">
            <StepButton label="−" onPress={() => update({ reps: clamp(nextSet.reps - 1, BOUNDS.reps.min, BOUNDS.reps.max) })} />
            <StepButton label="+" onPress={() => update({ reps: clamp(nextSet.reps + 1, BOUNDS.reps.min, BOUNDS.reps.max) })} />
          </View>
        </View>
        <View className="flex-1 items-center rounded-btn border border-dark-600 bg-dark-700 px-1 py-2.5">
          <Text className="mb-1 text-[10px] tracking-wide text-dark-400">{t('plan.colWeight')}</Text>
          <NumberInput
            kind="weight"
            value={nextSet.weight}
            onChange={(weight) => update({ weight })}
            accessibilityLabel={t('rest.nextSetWeight')}
            className="mb-1.5 w-full text-[17px]"
          />
          <View className="flex-row gap-1.5">
            <StepButton
              label="−"
              onPress={() => update({ weight: lift ? nextLiftLoad(nextSet.weight, -1, max) : Math.max(0, nextLoad(nextSet.weight, -1)) })}
            />
            <StepButton
              label="+"
              onPress={() => update({ weight: lift ? nextLiftLoad(nextSet.weight, 1, max) : nextLoad(nextSet.weight, 1) })}
            />
          </View>
          {pct != null && <Text className="mt-1.5 text-[11px] text-dark-300">{pct}%</Text>}
        </View>
        {!lift && (
          <View className="flex-1 items-center rounded-btn border border-dark-600 bg-dark-700 px-1 py-2.5">
            <Text className="mb-1 text-[10px] tracking-wide text-dark-400">{t('sets.colRpe')}</Text>
            <NumberInput
              kind="rpe"
              value={nextSet.rpe}
              onChange={(rpe) => update({ rpe })}
              accessibilityLabel={t('rest.nextSetRpe')}
              className="w-full py-1.5 text-xl"
              style={{ color: rpeColor(nextSet.rpe) }}
            />
          </View>
        )}
      </View>
    </View>
  )
}
