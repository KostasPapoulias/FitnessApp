import { Pressable, ScrollView, Text, View } from 'react-native'
import { useT } from '../../i18n'
import {
  Experience, liftOptions, nextLiftLoad, percentOf, RECEIVE_LABEL, Receive, START_LABEL, Start,
} from '../../lib/weightlifting'
import { BOUNDS, clamp } from '../../lib/workout'
import { SelectedExercise, useWorkoutStore } from '../../store/useWorkoutStore'
import { useWeightliftingStore } from '../../store/useWeightliftingStore'
import { ModalityIcon } from '../icons'
import { NumberInput } from './NumberInput'
import { StepButton } from './Stepper'

/**
 * A weightlifting lift on the plan screen. Unlike a strength exercise there's
 * no RPE: each set is a weight, with its share of your max beside it, and the
 * rest follows the intensity unless you set it yourself.
 */
export function LiftPlanCard({ se, ei }: { se: SelectedExercise; ei: number }) {
  const { t, tn } = useT()
  const experience: Experience = useWeightliftingStore((s) => s.summary?.experience) ?? 'intermediate'
  const updateSet = useWorkoutStore((s) => s.updateSet)
  const removeSet = useWorkoutStore((s) => s.removeSet)
  const addSet = useWorkoutStore((s) => s.addSet)
  const copySetDown = useWorkoutStore((s) => s.copySetDown)
  const setExerciseRest = useWorkoutStore((s) => s.setExerciseRest)
  const setLiftVariant = useWorkoutStore((s) => s.setLiftVariant)
  const removeExerciseAt = useWorkoutStore((s) => s.removeExerciseAt)

  const ex = se.exercise
  const lift = se.lift!
  const max = lift.max?.weight ?? null
  const style = ex.liftStyle ?? null
  const rest = se.sets[0]?.restSeconds ?? 120

  return (
    <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      <View className="flex-row items-center gap-3 px-4 pb-3 pt-4">
        <View className="h-10 w-10 items-center justify-center rounded-[10px] bg-dark-700">
          <ModalityIcon modality="Weightlifting" className="h-5 w-5 text-dark-300" />
        </View>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-base font-bold text-dark-100">{ex.name}</Text>
          <Text className={`mt-0.5 text-xs ${lift.max?.estimated ? 'italic text-dark-400' : 'text-dark-300'}`}>
            {!lift.max ? t('wl.noMax') : lift.max.estimated ? t('wl.maxEstimate', { kg: lift.max.weight }) : t('wl.max', { kg: lift.max.weight })}
          </Text>
        </View>
        <Text className="text-xs text-dark-300">{tn('calendar.sets', se.sets.length)}</Text>
      </View>

      {!lift.max && <Text className="-mt-1 px-4 pb-3 text-[11.5px] leading-snug text-dark-400">{t('wl.noMaxHint')}</Text>}

      {/* Variant: where the bar starts, how it's received. Fewer options for beginners */}
      {style && (
        <View className="gap-2 pb-3">
          <ChipRow
            label={t('wl.startLabel')}
            options={withCurrent(liftOptions(style, experience).starts, lift.start)}
            value={lift.start}
            labelOf={(o) => t(START_LABEL[o])}
            onChange={(start) => setLiftVariant(ei, start, lift.receive)}
          />
          <ChipRow
            label={t('wl.receiveLabel')}
            options={withCurrent(liftOptions(style, experience).receives, lift.receive)}
            value={lift.receive}
            labelOf={(o) => t(RECEIVE_LABEL[o])}
            onChange={(receive) => setLiftVariant(ei, lift.start, receive)}
          />
        </View>
      )}

      <View className="flex-row items-center gap-1 px-4 py-1">
        <View className="w-[22px]" />
        <Text className="flex-1 text-center text-[10px] tracking-wider text-dark-400">{t('plan.colReps')}</Text>
        <Text className="flex-[1.3] text-center text-[10px] tracking-wider text-dark-400">KG</Text>
        <Text className="w-[40px] text-center text-[10px] tracking-wider text-dark-400">%</Text>
        <View className="w-[24px]" />
      </View>

      {se.sets.map((s, si) => {
        const pct = percentOf(s.weight, max)
        return (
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
              <View className="flex-[1.3] flex-row items-center gap-1">
                <StepButton label="−" onPress={() => updateSet(ei, si, { weight: nextLiftLoad(s.weight, -1, max) })} />
                <NumberInput
                  kind="weight"
                  value={s.weight}
                  onChange={(weight) => updateSet(ei, si, { weight })}
                  accessibilityLabel={`${t('live.setLabel', { n: si + 1 })} kg`}
                  className="flex-1 text-[15px]"
                />
                <StepButton label="+" onPress={() => updateSet(ei, si, { weight: nextLiftLoad(s.weight, 1, max) })} />
              </View>
              <Text
                className={`w-[40px] text-center text-[13px] font-bold ${pct != null && pct >= 90 ? 'text-brand-orange' : 'text-dark-300'}`}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {pct != null ? `${pct}` : '—'}
              </Text>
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
        )
      })}

      {/* Rest: by intensity until you set it; the first tap starts from 2:00 */}
      <View className="mx-4 mt-2 flex-row items-center justify-between border-t border-dark-600 py-3">
        <View className="flex-1 pr-2">
          <Text className="text-[13.5px] text-dark-200">
            ⏱️ {se.restManual ? t('plan.restBetween') : t('wl.restAuto')}
          </Text>
          {!se.restManual && <Text className="mt-0.5 text-[11px] text-dark-400">{t('wl.restAutoHint')}</Text>}
        </View>
        <View className="flex-row items-center gap-1.5">
          <StepButton label="−" onPress={() => setExerciseRest(ei, (se.restManual ? rest : 120) - 15)} />
          <Text className="min-w-[46px] text-center text-[15px] font-bold text-dark-100">
            {se.restManual ? t('unit.seconds', { n: rest }) : t('wl.auto')}
          </Text>
          <StepButton label="+" onPress={() => setExerciseRest(ei, (se.restManual ? rest : 120) + 15)} />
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

/** The options to show: the experience's list, plus the current choice if it isn't in it */
const withCurrent = <T extends string>(options: T[], current: T | null): T[] =>
  current && !options.includes(current) ? [...options, current] : options

function ChipRow<T extends Start | Receive>({
  label, options, value, labelOf, onChange,
}: {
  label: string
  options: T[]
  value: T | null
  labelOf: (o: T) => string
  onChange: (o: T) => void
}) {
  return (
    <View>
      <Text className="mb-1.5 px-4 text-[10px] font-bold tracking-wider text-dark-400">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4">
        {options.map((o) => {
          const on = o === value
          return (
            <Pressable
              key={o}
              onPress={() => onChange(o)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              className={`rounded-full border px-3 py-1.5 ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-700'}`}
            >
              <Text className={`text-xs font-semibold ${on ? 'text-black' : 'text-dark-300'}`}>{labelOf(o)}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}
