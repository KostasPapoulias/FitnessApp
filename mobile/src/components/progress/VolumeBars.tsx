import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { MessageKey, useT } from '../../i18n'
import { useThemeColors } from '../../theme/useThemeColors'
import { VolumeWeek } from '../../types'

/**
 * Weekly training volume as bars (zeros show weeks off). One control switches
 * between tonnage, systemic load and sets, since tonnage alone reads as
 * nothing for runners and bodyweight work.
 *
 * Ported from frontend/src/components/progress/VolumeBars.tsx. The web drew
 * these with divs too, so no SVG: each bar is a Pressable column with a View
 * inside whose height is a percentage. The web's hardcoded English text is
 * translated here (volume.* keys).
 */

type Metric = 'volumeKg' | 'load' | 'sets'

const METRICS: { key: Metric; label: MessageKey; help: MessageKey }[] = [
  { key: 'volumeKg', label: 'volume.tonnage', help: 'volume.tonnageHelp' },
  { key: 'load', label: 'volume.load', help: 'volume.loadHelp' },
  { key: 'sets', label: 'volume.sets', help: 'volume.setsHelp' },
]

/** A YYYY-MM-DD week from its parts (new Date("2026-12-07") would read it as UTC). */
const fmtWeek = (dateOnly: string, intl: string) => {
  const [y, m, d] = dateOnly.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(intl, { day: 'numeric', month: 'short' })
}

const compact = (value: number) =>
  value >= 10000 ? `${Math.round(value / 1000)}k` : value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${Math.round(value)}`

export function VolumeBars({
  weeks,
  thisWeek,
  previousWeek,
}: {
  weeks: VolumeWeek[]
  thisWeek: VolumeWeek | null
  previousWeek: VolumeWeek | null
}) {
  const { t, tn, intl } = useT()
  const { teal, neutral } = useThemeColors()

  /**
   * Opens on the metric the athlete's training registers in. An initialiser
   * only: deriving it every render would override the control.
   */
  const [metric, setMetric] = useState<Metric>(() => {
    const totalVolume = weeks.reduce((sum, w) => sum + w.volumeKg, 0)
    const totalSets = weeks.reduce((sum, w) => sum + w.sets, 0)
    return totalVolume === 0 && totalSets > 0 ? 'sets' : 'volumeKg'
  })
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const format = (m: Metric, value: number) =>
    m === 'volumeKg'
      ? `${compact(value)} kg`
      : m === 'load'
        ? t('volume.loadValue', { n: compact(value) })
        : tn('volume.setsValue', value)

  const active = activeIndex != null ? weeks[activeIndex] : null
  const meta = METRICS.find((m) => m.key === metric)!
  const max = useMemo(() => Math.max(1, ...weeks.map((w) => w[metric])), [weeks, metric])

  const change =
    thisWeek && previousWeek && previousWeek[metric] > 0
      ? Math.round(((thisWeek[metric] - previousWeek[metric]) / previousWeek[metric]) * 100)
      : null

  return (
    <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      <View className="p-4 pb-3">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text className="text-xs uppercase tracking-wider text-dark-300">{t('volume.thisWeek')}</Text>
            <Text className="mt-1 text-3xl font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
              {thisWeek ? format(metric, thisWeek[metric]) : '—'}
            </Text>
            {change != null && (
              <Text
                className={`mt-1 text-xs font-medium ${
                  change > 0 ? 'text-brand-green' : change < 0 ? 'text-brand-orange' : 'text-dark-300'
                }`}
              >
                {change > 0 ? '↑' : change < 0 ? '↓' : '→'} {t('volume.vsLastWeek', { change: Math.abs(change) })}
              </Text>
            )}
          </View>

          {/* Metric switch */}
          <View className="flex-row rounded-full border border-dark-600 bg-dark-900 p-0.5">
            {METRICS.map((m) => (
              <Pressable
                key={m.key}
                onPress={() => setMetric(m.key)}
                className={`rounded-full px-2.5 py-1 ${metric === m.key ? 'bg-brand-teal' : ''}`}
              >
                <Text className={`text-[11px] font-semibold ${metric === m.key ? 'text-black' : 'text-dark-300'}`}>
                  {t(m.label)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Text className="mt-2 text-[11px] leading-relaxed text-dark-400">{t(meta.help)}</Text>
      </View>

      {/* Bars: each a tap target, its height a percentage of the tallest week */}
      <View className="px-4 pb-1">
        <View className="h-[120px] flex-row items-end gap-[3px]">
          {weeks.map((week, i) => {
            const value = week[metric]
            const heightPct = value > 0 ? Math.max((value / max) * 100, 4) : 2
            const isActive = activeIndex === i
            return (
              <Pressable
                key={week.weekStart}
                onPress={() => setActiveIndex(isActive ? null : i)}
                className="h-full flex-1 justify-end"
                accessibilityLabel={`${t('volume.weekOf', { date: fmtWeek(week.weekStart, intl) })}: ${format(metric, value)}`}
              >
                <View
                  className="w-full rounded-t-[2px]"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: value > 0 ? teal : neutral[600],
                    opacity: activeIndex == null || isActive ? 1 : 0.4,
                  }}
                />
              </Pressable>
            )
          })}
        </View>

        <View className="mt-1.5 flex-row justify-between">
          <Text className="text-[10px] text-dark-400">{weeks.length > 0 ? fmtWeek(weeks[0].weekStart, intl) : ''}</Text>
          <Text className="text-[10px] text-dark-400">{weeks.length > 0 ? t('volume.thisWeekAxis') : ''}</Text>
        </View>
      </View>

      {/* The tapped week, with every metric */}
      <View className="border-t border-dark-700 px-4 py-3">
        {active ? (
          <>
            <Text className="text-sm font-semibold text-dark-100">
              {t('volume.weekOf', { date: fmtWeek(active.weekStart, intl) })}
            </Text>
            <Text className="mt-1 text-xs text-dark-300" style={{ fontVariant: ['tabular-nums'] }}>
              {active.sessions === 0
                ? t('volume.weekOff')
                : tn('volume.weekTotals', active.sessions, {
                    sets: active.sets,
                    kg: compact(active.volumeKg),
                    load: compact(active.load),
                  })}
            </Text>
          </>
        ) : (
          <Text className="text-xs text-dark-400">{t('volume.tapHint', { metric: t(meta.label) })}</Text>
        )}
      </View>
    </View>
  )
}
