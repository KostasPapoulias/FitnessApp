import { router, Stack } from 'expo-router'
import { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'
import { KeyboardAwareScrollView, KeyboardToolbar } from 'react-native-keyboard-controller'
import { LightbulbIcon, ModalityIcon } from '../../../components/icons'
import { LiftPlanCard } from '../../../components/workout/LiftPlanCard'
import { useTabBarClearance } from '../../../components/workout/ContinueTray'
import { NumberInput } from '../../../components/workout/NumberInput'
import { StepButton } from '../../../components/workout/Stepper'
import { MessageKey, useT } from '../../../i18n'
import { BOUNDS, clamp, estimateMinutes, nextLoad, rpeColor } from '../../../lib/workout'
import { SelectedExercise, useWorkoutStore } from '../../../store/useWorkoutStore'

/** Badge for how a suggestion was worked out. Status colours, the same in both themes. */
const BASIS: Record<string, { label: MessageKey; className: string }> = {
  progression: { label: 'plan.basisProgress', className: 'text-brand-green bg-brand-green/10' },
  repeat: { label: 'plan.basisRepeat', className: 'text-brand-teal bg-brand-teal/10' },
  deload: { label: 'plan.basisBackOff', className: 'text-brand-yellow bg-brand-yellow/10' },
  return: { label: 'plan.basisEasingIn', className: 'text-brand-purple bg-brand-purple/10' },
  estimate: { label: 'plan.basisEstimate', className: 'text-dark-300 bg-dark-700' },
  default: { label: 'plan.basisNew', className: 'text-dark-300 bg-dark-700' },
}

/** Height of the floating Start button area, so the list can scroll clear of it */
const START_SPACE = 96

/**
 * Strength step 3: reps, weight, RPE and rest for every set, before starting.
 * On arrival it asks the server for suggestions from your history ("last time
 * 60 kg × 8 at RPE 7, try 62.5"); the 0 kg defaults show until they land.
 */
export default function PlanSets() {
  const { t } = useT()
  const selected = useWorkoutStore((s) => s.selectedExercises)
  const suggestionsLoading = useWorkoutStore((s) => s.suggestionsLoading)
  const bottom = useTabBarClearance()

  useEffect(() => {
    void useWorkoutStore.getState().loadSuggestions()
  }, [])

  const totalSets = selected.reduce((sum, se) => sum + (se.skipped ? 0 : se.sets.length), 0)

  if (selected.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-dark-900 px-5">
        <Text className="mb-4 text-lg text-dark-100">{t('live.noExercises')}</Text>
        <Pressable onPress={() => router.back()} className="rounded-btn bg-brand-teal px-6 py-3 active:opacity-80">
          <Text className="font-bold text-black">{t('live.browseExercises')}</Text>
        </Pressable>
      </View>
    )
  }

  // A weightlifting session is built, not just planned
  const building = selected.some((se) => se.lift)

  return (
    <View className="flex-1 bg-dark-900">
      {building && <Stack.Screen options={{ title: t('wl.planTitle') }} />}
      {/*
        KeyboardAwareScrollView scrolls the focused number above the keyboard.
        bottomOffset keeps it clear of the toolbar too.
      */}
      <KeyboardAwareScrollView
        bottomOffset={60}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-5 pt-2"
        contentContainerStyle={{ paddingBottom: START_SPACE + 24 }}
      >
        <Text className="mb-4 text-[13px] text-dark-300">{t('plan.subtitle', { count: selected.length })}</Text>

        <View className="mb-5 flex-row gap-2.5">
          <Stat value={String(totalSets)} label={t('plan.statTotalSets')} />
          <Stat value={String(selected.length)} label={t('plan.statExercises')} />
          <Stat value={`~${t('unit.minutes', { n: estimateMinutes(selected) })}`} label={t('plan.statDuration')} />
        </View>

        {/* The strength tip (copy to remaining, last time's numbers); lifts have their own builder */}
        {!building && (
          <View className="mb-4 flex-row gap-2.5 rounded-card border border-brand-teal/25 bg-brand-teal/10 p-3.5">
            <LightbulbIcon className="h-4 w-4 text-brand-teal" />
            <Text className="flex-1 text-[12.5px] leading-relaxed text-dark-200">
              {suggestionsLoading ? (
                t('plan.checkingLast')
              ) : (
                <>
                  {t('plan.tipBefore')} <Text className="text-brand-teal">{t('plan.tipLink')}</Text> {t('plan.tipAfter')}
                </>
              )}
            </Text>
          </View>
        )}

        <View className="gap-4">
          {/* Weightlifting lifts plan in % of a max; everything else in reps × kg × RPE */}
          {selected.map((se, ei) =>
            se.lift ? (
              <LiftPlanCard key={se.exercise.id} se={se} ei={ei} />
            ) : (
              <ExerciseCard key={se.exercise.id} se={se} ei={ei} />
            ),
          )}
          <Pressable
            onPress={() => router.back()}
            className="items-center rounded-card border border-dashed border-dark-500 bg-dark-800 py-4 active:opacity-70"
          >
            <Text className="text-sm font-semibold text-dark-200">{t('plan.addExercise')}</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>

      {/* Floating start button, above the tab bar */}
      <View className="absolute left-5 right-5" style={{ bottom }}>
        <Pressable
          onPress={() => router.push('/workout/active')}
          disabled={totalSets === 0}
          className={`items-center rounded-card bg-brand-teal py-[18px] active:opacity-80 ${totalSets === 0 ? 'opacity-40' : ''}`}
          style={{ boxShadow: '0 8px 24px -6px rgba(0,212,170,0.4)' }}
        >
          <Text className="text-[17px] font-extrabold text-black">{t('plan.start', { sets: totalSets })}</Text>
        </Pressable>
      </View>

      {/* "Done" bar above the number pad, which has no return key on iOS */}
      <KeyboardToolbar doneText={t('common.done')} showArrows={false} />
    </View>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1 items-center rounded-card border border-dark-600 bg-dark-800 px-2 py-4">
      <Text className="text-[22px] font-extrabold text-dark-100">{value}</Text>
      <Text className="mt-1 text-[11px] text-dark-300">{label}</Text>
    </View>
  )
}

/** One exercise: why these numbers, a row per set, rest, add / remove. */
function ExerciseCard({ se, ei }: { se: SelectedExercise; ei: number }) {
  const { t, tn } = useT()
  const updateSet = useWorkoutStore((s) => s.updateSet)
  const removeSet = useWorkoutStore((s) => s.removeSet)
  const addSet = useWorkoutStore((s) => s.addSet)
  const copySetDown = useWorkoutStore((s) => s.copySetDown)
  const setExerciseRest = useWorkoutStore((s) => s.setExerciseRest)
  const removeExerciseAt = useWorkoutStore((s) => s.removeExerciseAt)

  const ex = se.exercise
  const rest = se.sets[0]?.restSeconds ?? 90
  const basis = se.suggestion ? (BASIS[se.suggestion.basis] ?? BASIS.default) : null

  return (
    <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      <View className="flex-row items-center gap-3 px-4 pb-3 pt-4">
        <View className="h-10 w-10 items-center justify-center rounded-[10px] bg-dark-700">
          <ModalityIcon modality={ex.modality} className="h-5 w-5 text-dark-300" />
        </View>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-base font-bold text-dark-100">{ex.name}</Text>
          <Text className="mt-0.5 text-xs text-dark-300">{ex.modality}</Text>
        </View>
        <Text className="text-xs text-dark-300">{tn('calendar.sets', se.sets.length)}</Text>
      </View>

      {se.suggestion && basis && (
        <View className="-mt-1 flex-row items-start gap-2 px-4 pb-3">
          <Text className={`rounded-badge px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider ${basis.className}`}>
            {t(basis.label)}
          </Text>
          <Text className="flex-1 text-[11.5px] leading-snug text-dark-300">
            {se.suggestion.note}
            {se.edited && <Text className="text-dark-400">{t('plan.edited')}</Text>}
          </Text>
        </View>
      )}

      {/* Column headers: same widths as the rows below */}
      <View className="flex-row items-center gap-1 px-4 py-1">
        <View className="w-[22px]" />
        <Text className="flex-1 text-center text-[10px] tracking-wider text-dark-400">{t('plan.colReps')}</Text>
        <Text className="flex-1 text-center text-[10px] tracking-wider text-dark-400">{t('plan.colWeight')}</Text>
        <Text className="w-[38px] text-center text-[10px] tracking-wider text-dark-400">RPE</Text>
        <View className="w-[24px]" />
      </View>

      {se.sets.map((s, si) => (
        <View key={si}>
          <View className="flex-row items-center gap-1 px-4 py-1.5">
            <View className="h-[22px] w-[22px] items-center justify-center rounded-badge border border-dark-600 bg-dark-700">
              <Text className="text-[11px] font-bold text-dark-200">{si + 1}</Text>
            </View>

            <View className="flex-1 flex-row items-center gap-1">
              <StepButton label="−" onPress={() => updateSet(ei, si, { reps: clamp(s.reps - 1, BOUNDS.reps.min, BOUNDS.reps.max) })} />
              <NumberInput
                kind="reps"
                value={s.reps}
                onChange={(reps) => updateSet(ei, si, { reps })}
                accessibilityLabel={`${t('live.setLabel', { n: si + 1 })} ${t('plan.colReps')}`}
                className="flex-1 text-[15px]"
              />
              <StepButton label="+" onPress={() => updateSet(ei, si, { reps: clamp(s.reps + 1, BOUNDS.reps.min, BOUNDS.reps.max) })} />
            </View>

            <View className="flex-1 flex-row items-center gap-1">
              <StepButton label="−" onPress={() => updateSet(ei, si, { weight: Math.max(0, nextLoad(s.weight, -1)) })} />
              <NumberInput
                kind="weight"
                value={s.weight}
                onChange={(weight) => updateSet(ei, si, { weight })}
                accessibilityLabel={`${t('live.setLabel', { n: si + 1 })} ${t('plan.colWeight')}`}
                className="flex-1 text-[15px]"
              />
              <StepButton label="+" onPress={() => updateSet(ei, si, { weight: nextLoad(s.weight, 1) })} />
            </View>

            <NumberInput
              kind="rpe"
              value={s.rpe}
              onChange={(rpe) => updateSet(ei, si, { rpe })}
              accessibilityLabel={`${t('live.setLabel', { n: si + 1 })} RPE`}
              className="w-[38px] text-[15px]"
              style={{ color: rpeColor(s.rpe) }}
            />

            <Pressable
              onPress={() => removeSet(ei, si)}
              disabled={se.sets.length <= 1}
              hitSlop={6}
              accessibilityLabel={t('plan.removeSet', { n: si + 1 })}
              className={`h-6 w-6 items-center justify-center ${se.sets.length <= 1 ? 'opacity-30' : ''}`}
            >
              <Text className="text-base text-dark-400">×</Text>
            </Pressable>
          </View>

          {si < se.sets.length - 1 && (
            <Pressable onPress={() => copySetDown(ei, si)} hitSlop={4} className="items-center pb-1">
              <Text className="text-[11px] text-dark-400">{t('plan.copyToRemaining')}</Text>
            </Pressable>
          )}
        </View>
      ))}

      <View className="mx-4 mt-2 flex-row items-center justify-between border-t border-dark-600 py-3">
        <Text className="text-[13.5px] text-dark-200">⏱️ {t('plan.restBetween')}</Text>
        <View className="flex-row items-center gap-1.5">
          <StepButton label="−" onPress={() => setExerciseRest(ei, rest - 15)} disabled={rest <= 0} />
          <Text className="min-w-[46px] text-center text-[15px] font-bold text-dark-100">{t('unit.seconds', { n: rest })}</Text>
          <StepButton label="+" onPress={() => setExerciseRest(ei, rest + 15)} />
        </View>
      </View>

      <View className="flex-row gap-2 px-4 pb-4">
        <Pressable
          onPress={() => addSet(ei)}
          className="flex-1 items-center rounded-btn border border-dashed border-dark-500 py-3 active:opacity-70"
        >
          <Text className="text-[13px] font-semibold text-dark-300">{t('plan.addSet')}</Text>
        </Pressable>
        <Pressable
          onPress={() => removeExerciseAt(ei)}
          className="items-center rounded-btn border border-brand-red/40 bg-brand-red/10 px-4 py-3 active:opacity-70"
        >
          <Text className="text-[13px] font-semibold text-brand-red">{t('plan.removeExercise')}</Text>
        </Pressable>
      </View>
    </View>
  )
}
