import { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useT } from '../../i18n'
import {
  Experience, MISS_LABEL, MISS_REASONS, nextLiftLoad, percentOf, RECEIVE_LABEL, receiveOptions,
} from '../../lib/weightlifting'
import { BOUNDS, clamp } from '../../lib/workout'
import { useWeightliftingStore } from '../../store/useWeightliftingStore'
import { useWorkoutStore } from '../../store/useWorkoutStore'
import { TrophyIcon } from '../icons'
import { NumberInput } from './NumberInput'
import { StepButton } from './Stepper'

/**
 * The current set of a weightlifting lift: weight (with its % of your max),
 * reps, how the bar was received, and which reps were made, with why a miss
 * happened. Every rep counts as made until tapped; a miss is logged too: it
 * still costs fatigue, and where and why misses happen is worth knowing.
 */
export function LiftSetCard({ exIdx, setIdx }: { exIdx: number; setIdx: number }) {
  const { t } = useT()
  const se = useWorkoutStore((s) => s.selectedExercises[exIdx])
  const updateSet = useWorkoutStore((s) => s.updateSet)
  const experience: Experience = useWeightliftingStore((s) => s.summary?.experience) ?? 'intermediate'
  const set = se?.sets[setIdx]
  if (!se?.lift || !set) return null

  const max = se.lift.max?.weight ?? null
  const pct = percentOf(set.weight, max)
  const made = set.made ?? set.reps
  const style = se.exercise.liftStyle
  const planned = se.lift.receive
  const received = set.receive ?? planned
  const update = (patch: Parameters<typeof updateSet>[2]) => updateSet(exIdx, setIdx, patch)

  return (
    <View className="mt-4 overflow-hidden rounded-card border border-brand-teal/30 bg-brand-teal/5">
      <View className="flex-row items-center gap-3 bg-brand-teal/10 px-4 py-3.5">
        <View className="h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-brand-teal">
          <Text className="text-base font-extrabold text-black">{setIdx + 1}</Text>
        </View>
        <Text className="text-base font-bold text-dark-100">{t('live.currentSet')}</Text>
      </View>

      <View className="flex-row gap-2.5 p-3.5">
        <View className="min-w-0 flex-[1.3] rounded-btn border border-dark-600 bg-dark-800 px-2 py-3.5">
          <Text className="mb-2.5 text-center text-[10px] tracking-widest text-dark-300">{t('live.weightKg')}</Text>
          <View className="flex-row items-center gap-1.5">
            <StepButton size="lg" label="−" onPress={() => update({ weight: nextLiftLoad(set.weight, -1, max) })} />
            <NumberInput
              kind="weight"
              value={set.weight}
              onChange={(weight) => update({ weight })}
              accessibilityLabel={t('live.weightKg')}
              className="flex-1 text-[26px]"
            />
            <StepButton size="lg" label="+" onPress={() => update({ weight: nextLiftLoad(set.weight, 1, max) })} />
          </View>
          <Text className={`mt-2.5 text-center text-xs ${pct != null && pct >= 90 ? 'font-bold text-brand-orange' : 'text-dark-300'}`}>
            {pct != null ? t('wl.pctOfMax', { pct, kg: max! }) : t('wl.noMax')}
          </Text>
        </View>
        <View className="min-w-0 flex-1 rounded-btn border border-dark-600 bg-dark-800 px-2 py-3.5">
          <Text className="mb-2.5 text-center text-[10px] tracking-widest text-dark-300">{t('live.reps')}</Text>
          <View className="flex-row items-center gap-1">
            <StepButton label="−" onPress={() => update({ reps: clamp(set.reps - 1, BOUNDS.reps.min, 10) })} />
            <NumberInput
              kind="reps"
              value={set.reps}
              onChange={(reps) => update({ reps })}
              accessibilityLabel={t('live.reps')}
              className="flex-1 text-[24px]"
            />
            <StepButton label="+" onPress={() => update({ reps: clamp(set.reps + 1, BOUNDS.reps.min, 10) })} />
          </View>
        </View>
      </View>

      {/* How it was received: planned is preselected; a snatch caught in power is logged as power */}
      {style && planned && (
        <View className="px-4 pb-3">
          <Text className="mb-2 text-[11px] tracking-wide text-dark-300">{t('wl.received')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {receiveOptions(style, experience, planned).map((r) => {
              const on = r === received
              return (
                <Pressable
                  key={r}
                  onPress={() => update({ receive: r === planned ? undefined : r })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  className={`rounded-full border px-3 py-1.5 ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-800'}`}
                >
                  <Text className={`text-xs font-semibold ${on ? 'text-black' : 'text-dark-300'}`}>{t(RECEIVE_LABEL[r])}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}

      {/* Made / missed, one button per rep */}
      <View className="px-4 pb-4">
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-[11px] tracking-wide text-dark-300">{t('wl.made')}</Text>
          <Text className={`text-[13px] font-bold ${made < set.reps ? 'text-brand-red' : 'text-brand-green'}`}>
            {t('wl.madeCount', { made, reps: set.reps })}
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {Array.from({ length: set.reps }, (_, i) => {
            const ok = i < made
            return (
              <Pressable
                key={i}
                // Tapping a made rep marks one miss; tapping a miss makes it again
                onPress={() => update({ made: ok ? made - 1 : made + 1 })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ok }}
                accessibilityLabel={t('wl.rep', { n: i + 1 })}
                className={`h-11 min-w-[52px] flex-1 items-center justify-center rounded-[10px] border active:opacity-70 ${
                  ok ? 'border-brand-green/50 bg-brand-green/15' : 'border-brand-red/50 bg-brand-red/15'
                }`}
              >
                <Text className={`text-lg font-extrabold ${ok ? 'text-brand-green' : 'text-brand-red'}`}>{ok ? '✓' : '✗'}</Text>
              </Pressable>
            )
          })}
        </View>
        {made === set.reps && <Text className="mt-2 text-[11px] text-dark-400">{t('wl.madeHint')}</Text>}

        {/* A miss: why? Patterns over weeks show whether it's technique, position or nerve */}
        {made < set.reps && (
          <View className="mt-3">
            <Text className="mb-2 text-[11px] tracking-wide text-dark-300">{t('wl.missWhy')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {MISS_REASONS.map((r) => {
                const on = set.missReason === r
                return (
                  <Pressable
                    key={r}
                    onPress={() => update({ missReason: on ? undefined : r })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    className={`rounded-full border px-3 py-1.5 ${on ? 'border-brand-red bg-brand-red/20' : 'border-dark-600 bg-dark-800'}`}
                  >
                    <Text className={`text-xs font-semibold ${on ? 'text-brand-red' : 'text-dark-300'}`}>{t(MISS_LABEL[r])}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        )}
      </View>
    </View>
  )
}

/**
 * The PR moment: a banner across the top when the set just logged beat a best
 * (or set a first one). It stays 5 seconds, or until tapped.
 */
export function PrBanner() {
  const { t } = useT()
  const insets = useSafeAreaInsets()
  const prs = useWorkoutStore((s) => s.lastPrs)
  const clear = useWorkoutStore((s) => s.clearLastPrs)

  useEffect(() => {
    if (prs.length === 0) return
    const id = setTimeout(clear, 5000)
    return () => clearTimeout(id)
  }, [prs, clear])

  if (prs.length === 0) return null
  // A beaten best outranks a first record; the heaviest single outranks the rest
  const pr = [...prs].sort((a, b) => Number(b.previous != null) - Number(a.previous != null) || a.reps - b.reps)[0]

  return (
    <Pressable
      onPress={clear}
      className="absolute left-4 right-4 flex-row items-center gap-3 rounded-card border border-brand-yellow/60 bg-dark-800 px-4 py-3.5"
      style={{ top: insets.top + 8, boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}
    >
      <TrophyIcon className="h-7 w-7 text-brand-yellow" />
      <View className="flex-1">
        <Text className="text-base font-extrabold text-brand-yellow">
          {pr.previous != null ? t('wl.prTitle') : t('wl.firstRecord')}
        </Text>
        <Text className="text-[13px] text-dark-100">
          {t('wl.prLine', { lift: pr.exerciseName, reps: pr.reps, kg: pr.weight })}
          {pr.previous != null ? ` · ${t('wl.prBeat', { kg: pr.previous })}` : ''}
        </Text>
      </View>
    </Pressable>
  )
}
