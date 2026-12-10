import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { MadeDot, MissCross, Segmented } from '../../../components/lifting/bits'
import { StepButton } from '../../../components/workout/Stepper'
import { useT } from '../../../i18n'
import { cardMax, cardName, pctOf } from '../../../lib/liftLog'
import {
  Experience, liftName, MISS_LABEL, MISS_REASONS, RECEIVE_LABEL, Receive, receiveOptions,
} from '../../../lib/weightlifting'
import { useLiftLogStore } from '../../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * One row's sets, as a native sheet over the log (presentation: formSheet in
 * the stack's _layout). Pick a set, then: made or missed (or how many reps
 * were made), why, and how it was caught. The row itself can be changed or
 * deleted here too. Everything writes straight to the draft store, so the
 * log behind updates as you tap.
 */
export default function SetSheet() {
  const { t } = useT()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ key: string; row: string; set?: string }>()
  const lift = useLiftLogStore((s) => s.lifts.find((l) => l.key === params.key))
  const row = lift?.rows.find((r) => r.id === params.row)
  const summary = useWeightliftingStore((s) => s.summary)
  const experience: Experience = summary?.experience ?? 'intermediate'
  const [index, setIndex] = useState(Number(params.set ?? 0) || 0)
  const store = useLiftLogStore.getState()

  // The row was deleted (here, or the draft was cleared): nothing to show
  useEffect(() => {
    if (!row) router.back()
  }, [row])
  if (!lift || !row) return null

  const i = Math.min(index, row.sets - 1)
  const mark = row.marks[i]
  const missed = mark.made < row.reps
  const max = cardMax(lift, summary).max?.weight ?? null
  const pct = pctOf(row.weight, max)
  const set = (patch: Parameters<typeof store.markSet>[3]) => store.markSet(lift.key, row.id, i, patch)

  const style = lift.exercise?.liftStyle ?? null
  const planned = (lift.exercise?.liftMeta?.receive ?? null) as Receive | null

  return (
    <ScrollView className="flex-1 bg-dark-800" contentContainerClassName="px-4 pb-8 pt-5">
      <View className="flex-row items-baseline justify-between">
        <Text className="text-[26px] font-bold text-dark-100">
          {row.weight} kg × {row.reps}
          {row.sets > 1 && <Text className="text-lg font-normal text-dark-300"> · {t('set.n', { n: i + 1 })}</Text>}
        </Text>
        <Text numberOfLines={1} className="ml-3 flex-shrink text-sm text-dark-300">
          {cardName(lift)}{pct != null ? ` · ${pct}%` : ''}
        </Text>
      </View>

      {/* Which set: each with its mark */}
      {row.sets > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3" contentContainerClassName="gap-2">
          {row.marks.map((m, n) => (
            <Pressable
              key={n}
              onPress={() => setIndex(n)}
              className={`h-9 flex-row items-center gap-1.5 rounded-full border px-3 ${n === i ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-500'}`}
            >
              <Text className={`text-sm ${n === i ? 'font-semibold text-dark-100' : 'text-dark-300'}`}>{n + 1}</Text>
              {m.made >= row.reps ? <MadeDot size={8} /> : <MissCross size={10} />}
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Made or missed; with reps, how many were made */}
      <View className="mt-4">
        {row.reps === 1 || lift.parts ? (
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => set({ made: row.reps })}
              className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-btn border ${!missed ? 'border-brand-teal bg-brand-teal/15' : 'border-dark-600 bg-dark-700'}`}
            >
              <MadeDot size={10} />
              <Text className={`text-[17px] ${!missed ? 'font-semibold text-dark-100' : 'text-dark-300'}`}>{t('set.made')}</Text>
            </Pressable>
            <Pressable
              onPress={() => set({ made: row.reps - 1 })}
              className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-btn border"
              style={missed ? { borderColor: colors.miss, backgroundColor: `${colors.miss}26` } : { borderColor: colors.neutral[600], backgroundColor: colors.neutral[700] }}
            >
              <MissCross size={12} />
              <Text className={`text-[17px] ${missed ? 'font-semibold text-dark-100' : 'text-dark-300'}`}>{t('set.missed')}</Text>
            </Pressable>
          </View>
        ) : (
          <View>
            <Text className="mb-1.5 text-[13px] text-dark-300">{t('set.repsMade')}</Text>
            <Segmented
              options={Array.from({ length: row.reps + 1 }, (_, n) => String(n))}
              value={String(mark.made)}
              onChange={(v) => set({ made: Number(v) })}
            />
            <Text className="mt-2 text-xs leading-4 text-dark-300">{t('set.repsHint')}</Text>
          </View>
        )}
      </View>

      {/* A complex: which part failed (the ones after it weren't tried) */}
      {missed && lift.parts && (
        <View className="mt-4">
          <Text className="mb-2 text-[13px] text-dark-300">{t('set.missedOn')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {lift.parts.map((p, n) => {
              const on = (mark.missPart ?? lift.parts!.length - 1) === n
              return (
                <Pressable
                  key={n}
                  onPress={() => set({ missPart: n })}
                  className={`h-9 justify-center rounded-full border px-3.5 ${on ? 'border-dark-100 bg-dark-100' : 'border-dark-500'}`}
                >
                  <Text className={`text-[15px] ${on ? 'font-semibold text-dark-900' : 'text-dark-100'}`}>{liftName(p.exercise)}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}

      {missed && (
        <View className="mt-4">
          <Text className="mb-2 text-[13px] text-dark-300">
            {t('set.why')} <Text className="text-dark-400">{t('log.optional')}</Text>
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {MISS_REASONS.map((r) => {
              const on = mark.miss === r
              return (
                <Pressable
                  key={r}
                  onPress={() => set({ miss: on ? null : r })}
                  className={`h-9 justify-center rounded-full border px-3.5 ${on ? 'border-dark-100 bg-dark-100' : 'border-dark-500'}`}
                >
                  <Text className={`text-[15px] ${on ? 'font-semibold text-dark-900' : 'text-dark-100'}`}>{t(MISS_LABEL[r])}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}

      {/* How it was caught: a snatch or clean "in power"; a jerk's receive */}
      {style && style !== 'jerk' && (
        <View className="mt-4 flex-row items-center justify-between border-t border-dark-600 pt-4">
          <View className="flex-1 pr-3">
            <Text className="text-base text-dark-100">{t('set.caughtPower')}</Text>
            <Text className="text-[13px] text-dark-300">{t('set.caughtPowerHint')}</Text>
          </View>
          <Switch
            value={mark.receive === 'power'}
            onValueChange={(on) => set({ receive: on ? 'power' : null })}
            trackColor={{ true: colors.teal, false: colors.neutral[600] }}
            accessibilityLabel={t('set.caughtPower')}
          />
        </View>
      )}
      {style === 'jerk' && (
        <View className="mt-4 border-t border-dark-600 pt-4">
          <Text className="mb-2 text-[13px] text-dark-300">{t('set.received')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {receiveOptions(style, experience, planned).map((r) => {
              const on = (mark.receive ?? planned) === r
              return (
                <Pressable
                  key={r}
                  onPress={() => set({ receive: r === planned ? null : r })}
                  className={`h-9 justify-center rounded-full border px-3.5 ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-500'}`}
                >
                  <Text className={`text-[15px] ${on ? 'font-semibold text-black' : 'text-dark-100'}`}>{t(RECEIVE_LABEL[r])}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}

      {/* The row itself */}
      <View className="mt-5 gap-3 border-t border-dark-600 pt-4">
        <Text className="text-[13px] text-dark-300">{t('set.row')}</Text>
        <Stepper label={t('set.weight')} value={`${row.weight} kg`} onMinus={() => store.updateRow(lift.key, row.id, { weight: row.weight - 1 })} onPlus={() => store.updateRow(lift.key, row.id, { weight: row.weight + 1 })} />
        <Stepper label={t('set.reps')} value={String(row.reps)} onMinus={() => store.updateRow(lift.key, row.id, { reps: row.reps - 1 })} onPlus={() => store.updateRow(lift.key, row.id, { reps: row.reps + 1 })} />
        <Stepper label={t('set.sets')} value={String(row.sets)} onMinus={() => store.updateRow(lift.key, row.id, { sets: row.sets - 1 })} onPlus={() => store.updateRow(lift.key, row.id, { sets: row.sets + 1 })} />
        <View className="mt-1 flex-row justify-between">
          <Pressable
            onPress={() =>
              Alert.alert(t('set.deleteRow'), undefined, [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('common.delete'), style: 'destructive', onPress: () => store.removeRow(lift.key, row.id) },
              ])
            }
            hitSlop={8}
          >
            <Text className="text-[15px] font-semibold text-brand-red">{t('set.deleteRow')}</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Text className="text-[15px] font-bold text-brand-teal">{t('common.done')}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  )
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text className="text-base text-dark-100">{label}</Text>
      <View className="flex-row items-center gap-3">
        <StepButton label="−" onPress={onMinus} />
        <Text className="min-w-[64px] text-center text-[17px] font-bold text-dark-100">{value}</Text>
        <StepButton label="+" onPress={onPlus} />
      </View>
    </View>
  )
}
