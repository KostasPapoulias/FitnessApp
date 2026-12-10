import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useT } from '../../../i18n'
import { Ratio, techniqueRatios, techniqueVerdict } from '../../../lib/insights'
import { liftName, MISS_LABEL, MissReason } from '../../../lib/weightlifting'
import { Insights as InsightsData, weightliftingService } from '../../../services/weightlifting.service'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'

/**
 * Insights from your own numbers. Technique vs strength: your known maxes
 * against coaching ratios (estimates are never used). Rules of thumb, so the
 * wording is "likely", never a grade.
 */
export default function Insights() {
  const { t } = useT()
  const summary = useWeightliftingStore((s) => s.summary)
  const lifts = useWeightliftingStore((s) => s.lifts)
  const [data, setData] = useState<InsightsData | null>(null)

  useFocusEffect(
    useCallback(() => {
      void useWeightliftingStore.getState().load()
      weightliftingService.getInsights().then(setData).catch(() => {})
    }, []),
  )
  const nameOf = (id: string) => {
    const l = lifts.find((x) => x.id === id)
    return l ? liftName(l) : ''
  }

  /** The best made single of a lift, by catalogue name */
  const bestSingle = (name: string) => {
    const id = lifts.find((l) => l.name === name)?.id
    const singles = (summary?.bests ?? []).filter((b) => b.exerciseId === id && b.reps === 1)
    return singles.length ? Math.max(...singles.map((b) => b.weight)) : null
  }

  const ratios = summary
    ? techniqueRatios(summary.maxes, { snatch: bestSingle('Power Snatch'), clean: bestSingle('Power Clean') }, summary.experience ?? 'intermediate')
    : []
  const verdict = techniqueVerdict(ratios)

  return (
    <ScrollView className="flex-1 bg-dark-900" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-5 pb-10 pt-2">
      <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('ins.techniqueTitle')}</Text>
      {verdict && (
        <View className="mb-3 rounded-card border border-brand-teal/40 bg-brand-teal/10 px-4 py-3">
          <Text className="text-sm font-bold text-dark-100">{t(verdict)}</Text>
        </View>
      )}
      {ratios.length === 0 ? (
        <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
          <Text className="text-sm text-dark-300">{t('ins.needMaxes')}</Text>
        </View>
      ) : (
        <View className="gap-2.5">
          {ratios.map((r) => (
            <RatioRow key={r.id} ratio={r} />
          ))}
        </View>
      )}
      <Text className="mt-3 text-[11px] leading-relaxed text-dark-400">{t('ins.caveat')}</Text>

      {data && <Comfort data={data} nameOf={nameOf} />}
      {data && <Misses data={data} nameOf={nameOf} />}
    </ScrollView>
  )
}

/** One ratio: the value on a scale with the typical range shaded */
function RatioRow({ ratio }: { ratio: Ratio }) {
  const { t } = useT()
  // A scale 20 points either side of the range
  const lo = ratio.low - 20
  const hi = ratio.high + 20
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%` as const
  const color = ratio.status === 'ok' ? 'text-brand-green' : 'text-brand-orange'
  return (
    <View className="rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
      <View className="flex-row items-baseline justify-between">
        <Text className="flex-1 pr-2 text-sm font-semibold text-dark-100">{t(ratio.label)}</Text>
        <Text className={`text-lg font-extrabold ${color}`} style={{ fontVariant: ['tabular-nums'] }}>{ratio.value}%</Text>
      </View>
      <View className="mt-2 h-2 rounded-full bg-dark-700">
        <View
          className="absolute h-2 rounded-full bg-brand-teal/30"
          style={{ left: pos(ratio.low), width: `${((ratio.high - ratio.low) / (hi - lo)) * 100}%` }}
        />
        <View className="absolute -top-1 h-4 w-1 rounded-full bg-dark-100" style={{ left: pos(ratio.value) }} />
      </View>
      <Text className="mt-1.5 text-[11px] text-dark-400">{t('ins.typical', { low: ratio.low, high: ratio.high })}</Text>
      <Text className="mt-1 text-xs leading-relaxed text-dark-200">{t(ratio.meaning)}</Text>
    </View>
  )
}

/**
 * Make rate per band of the max at the time, for each competition lift with
 * attempts. The comfort zone is the heaviest band made at least 80% of the
 * time over 3+ attempts.
 */
function Comfort({ data, nameOf }: { data: InsightsData; nameOf: (id: string) => string }) {
  const { t } = useT()
  const lifts = data.comfort.filter((c) => c.bands.some((b) => b.attempts > 0))
  return (
    <View className="mt-7">
      <Text className="mb-2 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('ins.comfortTitle')}</Text>
      <Text className="mb-3 text-[11px] leading-relaxed text-dark-400">{t('ins.comfortHint', { days: data.days })}</Text>
      {lifts.length === 0 ? (
        <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
          <Text className="text-sm text-dark-300">{t('ins.comfortNone')}</Text>
        </View>
      ) : (
        <View className="gap-2.5">
          {lifts.map((c) => (
            <View key={c.exerciseId} className="rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
              <Text className="text-sm font-bold text-dark-100">{nameOf(c.exerciseId)}</Text>
              <Text className={`mt-0.5 text-xs ${c.comfortFrom != null ? 'text-brand-teal' : 'text-dark-400'}`}>
                {c.comfortFrom != null ? t('ins.comfortAt', { from: c.comfortFrom }) : t('ins.comfortNone')}
              </Text>
              {/* One bar per band: height = make rate, label = attempts */}
              <View className="mt-3 flex-row items-end gap-1.5">
                {c.bands.filter((b) => b.from >= 70).map((b) => {
                  const rate = b.attempts > 0 ? b.made / b.attempts : 0
                  const good = b.attempts >= 3 && rate >= 0.8
                  return (
                    <View key={b.from} className="flex-1 items-center">
                      <Text className="mb-1 text-[10px] text-dark-300">{b.attempts > 0 ? `${b.made}/${b.attempts}` : ''}</Text>
                      <View className="h-14 w-full justify-end rounded bg-dark-700">
                        <View
                          className={`w-full rounded ${good ? 'bg-brand-teal' : b.attempts > 0 ? 'bg-brand-orange' : ''}`}
                          style={{ height: `${Math.max(b.attempts > 0 ? 6 : 0, rate * 100)}%` }}
                        />
                      </View>
                      <Text className="mt-1 text-[10px] text-dark-400">{b.from >= 100 ? '100+' : `${b.from}`}</Text>
                    </View>
                  )
                })}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

/** Where and why misses happen; hesitation at known weights is called out */
function Misses({ data, nameOf }: { data: InsightsData; nameOf: (id: string) => string }) {
  const { t, tn } = useT()
  const m = data.misses
  return (
    <View className="mt-7">
      <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('ins.missTitle')}</Text>
      {m.missedReps === 0 ? (
        <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
          <Text className="text-sm text-dark-300">{t('ins.missNone', { days: data.days })}</Text>
        </View>
      ) : (
        <View className="gap-2.5 rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
          <Text className="text-sm font-bold text-dark-100">{tn('ins.missTotal', m.missedReps, { days: data.days })}</Text>
          <View>
            <Text className="mb-1 text-[10px] font-bold tracking-wider text-dark-400">{t('ins.missWhy')}</Text>
            {Object.entries(m.byReason).sort((a, b) => b[1] - a[1]).map(([reason, n]) => (
              <View key={reason} className="flex-row justify-between py-0.5">
                <Text className="text-[13px] text-dark-200">
                  {reason === 'unmarked' ? t('ins.missUnmarked') : t(MISS_LABEL[reason as MissReason])}
                </Text>
                <Text className="text-[13px] font-bold text-dark-100">{n}</Text>
              </View>
            ))}
          </View>
          <View>
            <Text className="mb-1 text-[10px] font-bold tracking-wider text-dark-400">{t('ins.missByLift')}</Text>
            {m.byLift.slice(0, 4).map((l) => (
              <View key={l.exerciseId} className="flex-row justify-between py-0.5">
                <Text className="text-[13px] text-dark-200">{nameOf(l.exerciseId)}</Text>
                <Text className="text-[13px] font-bold text-dark-100">{l.missed}</Text>
              </View>
            ))}
          </View>
          {m.hesitatedAtKnownWeight > 0 && (
            <Text className="rounded-btn bg-brand-yellow/10 px-3 py-2 text-xs leading-relaxed text-dark-100">
              {tn('ins.missHesitated', m.hesitatedAtKnownWeight)}
            </Text>
          )}
        </View>
      )}
    </View>
  )
}
