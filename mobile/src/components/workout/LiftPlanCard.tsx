import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useT } from '../../i18n'
import {
  applyPreset, BASE_LABEL, buildUp, liftName, nextLiftLoad, percentOf, Preset, prescribe,
  presetsFor, weightForPercent,
} from '../../lib/weightlifting'
import { BOUNDS, clamp, PlannedSet } from '../../lib/workout'
import { useFatigueStore } from '../../store/useFatigueStore'
import { SelectedExercise, useWorkoutStore } from '../../store/useWorkoutStore'
import { NumberInput } from './NumberInput'
import { StepButton } from './Stepper'

/**
 * A weightlifting lift on the plan screen. Three ways to set it up:
 *   1. Suggested: what a coach would write for this kind of lift (technique,
 *      volume, heavy, build to a single, PR attempt).
 *   2. Build it yourself: sets × reps @ %, or a build-up from one % to another.
 *   3. Fine-tune any set: reps, kg, or tap its % and type a new one.
 * No RPE: a lift set is a weight, with its share of your max beside it.
 */
export function LiftPlanCard({ se, ei }: { se: SelectedExercise; ei: number }) {
  const { t, tn } = useT()
  const { updateSet, removeSet, addSet, copySetDown, setExerciseRest, removeExerciseAt, replaceSets } =
    useWorkoutStore.getState()

  const ex = se.exercise
  const lift = se.lift!
  const max = lift.max?.weight ?? null
  const rest = se.sets[0]?.restSeconds ?? 120
  const baseLift = t(BASE_LABEL[ex.liftBase!])

  return (
    <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      <View className="flex-row items-start gap-3 px-4 pb-3 pt-4">
        <View className="min-w-0 flex-1">
          <Text className="text-base font-bold text-dark-100">{liftName(ex)}</Text>
          <Text className={`mt-0.5 text-xs ${lift.max?.estimated ? 'italic text-dark-400' : 'text-dark-300'}`}>
            {!lift.max
              ? t('wl.pctOfLiftNone', { lift: baseLift })
              : lift.max.estimated
                ? t('wl.pctOfLiftEstimate', { lift: baseLift, kg: lift.max.weight })
                : t('wl.pctOfLift', { lift: baseLift, kg: lift.max.weight })}
          </Text>
        </View>
        <Text className="text-xs text-dark-300">{tn('calendar.sets', se.sets.length)}</Text>
      </View>

      {!lift.max && <Text className="-mt-1 px-4 pb-3 text-[11.5px] leading-snug text-dark-400">{t('wl.noMaxHint')}</Text>}

      <Presets se={se} onApply={(sets) => replaceSets(ei, sets)} />
      <Builder max={max} onApply={(sets) => replaceSets(ei, sets)} />

      {/* The sets themselves */}
      <View className="mt-1 flex-row items-center gap-1 px-4 py-1">
        <View className="w-[22px]" />
        <Text className="flex-1 text-center text-[10px] tracking-wider text-dark-400">{t('plan.colReps')}</Text>
        <Text className="flex-[1.3] text-center text-[10px] tracking-wider text-dark-400">KG</Text>
        <Text className="w-[46px] text-center text-[10px] tracking-wider text-dark-400">%</Text>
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
              {/* Type a % and the kg follows (needs a max) */}
              <View className={`w-[46px] rounded-badge ${max ? 'bg-dark-700' : ''}`}>
                {max && pct != null ? (
                  <NumberInput
                    kind="percent"
                    value={pct}
                    onChange={(p) => updateSet(ei, si, { weight: weightForPercent(max, p) })}
                    accessibilityLabel={`${t('live.setLabel', { n: si + 1 })} %`}
                    className={`py-1 text-[13px] ${pct >= 90 ? 'text-brand-orange' : 'text-dark-200'}`}
                  />
                ) : (
                  <Text className="text-center text-[13px] text-dark-400">—</Text>
                )}
              </View>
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
      {max != null && <Text className="px-4 pt-1 text-[10.5px] text-dark-400">{t('wl.pctTap')}</Text>}

      {/* Rest: a suggestion by intensity unless set by hand; the timer never forces it */}
      <View className="mx-4 mt-2 flex-row items-center justify-between border-t border-dark-600 py-3">
        <View className="flex-1 pr-2">
          <Text className="text-[13.5px] text-dark-200">⏱️ {se.restManual ? t('plan.restBetween') : t('wl.restAuto')}</Text>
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

/**
 * Suggested sessions for this kind of lift. The PR attempt shows only on a
 * lift that has a max, and it says what today's readiness thinks of it.
 */
function Presets({ se, onApply }: { se: SelectedExercise; onApply: (sets: PlannedSet[]) => void }) {
  const { t } = useT()
  const readiness = useFatigueStore((s) => (s.loaded ? s.readinessScore : null))
  const max = se.lift?.max?.weight ?? null
  const presets = presetsFor(se.exercise.liftMeta)
  if (presets.length === 0) return null

  const detail = (p: Preset) =>
    p.pr
      ? max ? t('wl.presetPr', { kg: Math.floor(max) + 1 }) : t('wl.presetBaseline')
      : p.toPct != null
        ? t('wl.presetBuild', { sets: p.sets, reps: p.reps, from: p.pct, to: p.toPct })
        : t('wl.presetStraight', { sets: p.sets, reps: p.reps, pct: p.pct })
  const hasPr = presets.some((p) => p.pr)

  return (
    <View className="pb-2">
      <Text className="mb-1.5 px-4 text-[10px] font-bold tracking-wider text-dark-400">{t('wl.suggested')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4">
        {presets.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => onApply(applyPreset(p, max))}
            className={`rounded-btn border px-3 py-2 active:opacity-70 ${p.pr ? 'border-brand-yellow/50 bg-brand-yellow/10' : 'border-dark-600 bg-dark-700'}`}
          >
            <Text className={`text-xs font-bold ${p.pr ? 'text-brand-yellow' : 'text-dark-100'}`}>{t(p.label)}</Text>
            <Text className="mt-0.5 text-[11px] text-dark-300">{detail(p)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {hasPr && (
        <Text className="mt-1.5 px-4 text-[11px] leading-snug text-dark-400">
          {!max
            ? t('wl.baseline')
            : readiness == null
              ? ''
              : readiness >= 70
                ? t('wl.prReady', { score: readiness })
                : t('wl.prReadinessLow', { score: readiness })}
        </Text>
      )}
    </View>
  )
}

/** sets × reps @ %, or a build-up from one % to another; replaces the sets */
function Builder({ max, onApply }: { max: number | null; onApply: (sets: PlannedSet[]) => void }) {
  const { t } = useT()
  const [mode, setMode] = useState<'same' | 'build'>('same')
  const [sets, setSets] = useState(5)
  const [reps, setReps] = useState(2)
  const [pct, setPct] = useState(70)
  const [toPct, setToPct] = useState(85)

  const build = () => (mode === 'build' && max ? buildUp(sets, reps, pct, toPct, max) : prescribe(sets, reps, pct, max))
  const preview = build()
  const kgLine = !max
    ? ''
    : mode === 'build'
      ? t('wl.applyRange', { from: preview[0].weight, to: preview[preview.length - 1].weight })
      : t('wl.applyEquals', { kg: preview[0].weight })

  return (
    <View className="mx-4 my-2 rounded-btn border border-dark-600 bg-dark-700/50 p-3">
      <View className="mb-2.5 flex-row items-center justify-between">
        <Text className="text-[10px] font-bold tracking-wider text-dark-400">{t('wl.build')}</Text>
        {max != null && (
          <View className="flex-row rounded-full border border-dark-600 bg-dark-800 p-0.5">
            {(['same', 'build'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                className={`rounded-full px-2.5 py-1 ${mode === m ? 'bg-brand-teal' : ''}`}
              >
                <Text className={`text-[11px] font-semibold ${mode === m ? 'text-black' : 'text-dark-300'}`}>
                  {t(m === 'same' ? 'wl.sameWeight' : 'wl.buildUp')}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {/* Three counters fit a row; a build-up's four wrap into two rows */}
      <View className="flex-row flex-wrap justify-between gap-y-2">
        <Counter half={mode === 'build'} label={t('wl.setsLabel')} value={sets} onChange={(v) => setSets(clamp(v, mode === 'build' ? 2 : 1, 12))} />
        <Counter half={mode === 'build'} label={t('wl.repsLabel')} value={reps} onChange={(v) => setReps(clamp(v, 1, 10))} />
        {max != null && <Counter half={mode === 'build'} label={t('wl.pctLabel')} value={pct} step={5} onChange={(v) => setPct(clamp(v, 20, 130))} />}
        {max != null && mode === 'build' && (
          <Counter half label={t('wl.toPctLabel')} value={toPct} step={5} onChange={(v) => setToPct(clamp(v, 20, 130))} />
        )}
      </View>
      <Pressable
        onPress={() => onApply(build())}
        className="mt-3 flex-row items-center justify-center gap-2 rounded-btn bg-brand-teal py-2.5 active:opacity-80"
      >
        <Text className="text-[13px] font-extrabold text-black">{t('wl.apply', { sets: mode === 'build' ? Math.max(2, sets) : sets, reps })}</Text>
        {kgLine ? <Text className="text-[12px] font-semibold text-black/70">{kgLine}</Text> : null}
      </Pressable>
    </View>
  )
}

function Counter({
  label, value, onChange, step = 1, half = false,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
  /** Two per row instead of three */
  half?: boolean
}) {
  return (
    <View className={`items-center rounded-btn border border-dark-600 bg-dark-800 py-2 ${half ? 'w-[48.5%]' : 'w-[32%]'}`}>
      <Text className="text-[9.5px] font-bold tracking-wider text-dark-400">{label}</Text>
      <View className="mt-1 flex-row items-center gap-1">
        <StepButton label="−" onPress={() => onChange(value - step)} />
        <Text className="min-w-[30px] text-center text-[15px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
          {value}
        </Text>
        <StepButton label="+" onPress={() => onChange(value + step)} />
      </View>
    </View>
  )
}
