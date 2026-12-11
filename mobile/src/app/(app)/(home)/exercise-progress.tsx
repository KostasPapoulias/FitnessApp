import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { StarFilledIcon } from '../../../components/icons'
import { Caption, Segmented, StatTile } from '../../../components/lifting/bits'
import { TrendChart, TrendPoint } from '../../../components/progress/TrendChart'
import { MessageKey, useT } from '../../../i18n'
import { inRange, Range, RANGES, rangeStats, repMaxes, setsLine } from '../../../lib/exerciseProgress'
import { progressService } from '../../../services/progress.service'
import { useThemeColors } from '../../../theme/useThemeColors'
import { E1rmPoint, ExerciseHistory } from '../../../types'

type Metric = 'e1rm' | 'top' | 'volume'
const METRICS: readonly Metric[] = ['e1rm', 'top', 'volume']
const METRIC_LABEL: Record<Metric, MessageKey> = {
  e1rm: 'progress.est1rmHeader',
  top: 'progress.metricTop',
  volume: 'progress.metricVolume',
}
const RANGE_LABEL: Record<Range, MessageKey> = {
  '3m': 'progress.range3m',
  '6m': 'progress.range6m',
  '1y': 'progress.range1y',
  all: 'progress.rangeAll',
}

const TABULAR = { fontVariant: ['tabular-nums' as const] }

/**
 * One exercise in detail, as a sheet that slides up from the bottom over
 * Progress (opened by tapping the chart in its card).
 *
 * Wiring:
 * - It's a route of the Home stack, presented as a native `formSheet` (see
 *   (home)/_layout.tsx): it opens at 75% height, drags up to full, and swipes
 *   down to close. The ScrollView is the screen's root, which is what lets the
 *   sheet grow when you scroll up from its top edge.
 * - Only the exercise's id and name travel in the URL. The data is two
 *   requests, in parallel: the e1RM series (every session) and the recent
 *   sessions with all their sets (the last 50).
 * - The numbers come from lib/exerciseProgress.ts; this file lays them out.
 */
export default function ExerciseProgress() {
  const { t, tn, intl } = useT()
  const { teal } = useThemeColors()
  const { exerciseId, name } = useLocalSearchParams<{ exerciseId: string; name?: string }>()
  const [series, setSeries] = useState<E1rmPoint[] | null>(null)
  const [history, setHistory] = useState<ExerciseHistory | null>(null)
  const [failed, setFailed] = useState(false)
  const [range, setRange] = useState<Range>('all')
  const [metric, setMetric] = useState<Metric>('e1rm')
  // Read once: render code can't call Date.now()
  const [now] = useState(() => Date.now())

  useEffect(() => {
    let live = true
    Promise.all([progressService.getExerciseSeries(exerciseId), progressService.getExerciseHistory(exerciseId)])
      .then(([s, h]) => {
        if (!live) return
        setSeries(s)
        setHistory(h)
      })
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [exerciseId])

  const day = (iso: string) => new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short' })
  const dayYear = (iso: string) => new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short', year: 'numeric' })

  const shownSeries = useMemo(() => inRange(series ?? [], (p) => p.at, range, now), [series, range, now])
  // Sessions come newest first; the charts want oldest first
  const entries = useMemo(() => [...(history?.entries ?? [])].reverse(), [history])
  const shownEntries = useMemo(() => inRange(entries, (e) => e.dateTime, range, now), [entries, range, now])
  const stats = useMemo(() => rangeStats(shownSeries), [shownSeries])
  const prIds = useMemo(() => new Set((series ?? []).filter((p) => p.isPr).map((p) => p.sessionId)), [series])
  const bestE1rm = history?.bestE1rm ?? null
  const reps = useMemo(() => repMaxes(history?.entries ?? [], bestE1rm), [history, bestE1rm])

  const points: TrendPoint[] = useMemo(() => {
    if (metric === 'e1rm') {
      return shownSeries.map((p) => ({
        at: p.at,
        value: p.e1rm,
        marked: p.isPr,
        detail: p.bestSet ? `${p.bestSet.weight}kg × ${p.bestSet.reps}` : undefined,
      }))
    }
    return shownEntries.flatMap((e) => {
      const value = metric === 'top' ? e.topWeight : e.totalVolume
      return value ? [{ at: e.dateTime, value, marked: prIds.has(e.sessionId), detail: setsLine(e) }] : []
    })
  }, [metric, shownSeries, shownEntries, prIds])

  // The sets cover the last 50 sessions; say so when there are more
  const capped = history != null && history.sessionCount > history.entries.length
  const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}${unit}`

  return (
    <ScrollView className="flex-1 bg-dark-900" contentContainerClassName="px-4 pb-12 pt-6">
      <View className="flex-row items-start gap-3">
        <View className="min-w-0 flex-1">
          <Text numberOfLines={2} className="text-[22px] font-bold text-dark-100">{name ?? ''}</Text>
          {history && (
            <Text className="mt-0.5 text-[15px] text-dark-300">
              {bestE1rm != null ? `${t('progress.est1rmHeader')} ${bestE1rm} kg · ` : ''}
              {tn('progress.sessionsCount', history.sessionCount)}
            </Text>
          )}
        </View>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
          <Text className="text-[17px] font-semibold text-brand-teal">{t('common.done')}</Text>
        </Pressable>
      </View>

      {failed ? (
        <Text className="mt-8 text-[15px] leading-5 text-dark-300">{t('progress.loadError')}</Text>
      ) : !series || !history ? (
        <ActivityIndicator className="mt-12" color={teal} />
      ) : (
        <>
          <View className="mt-4">
            <Segmented options={RANGES} value={range} onChange={setRange} label={(r) => t(RANGE_LABEL[r])} />
          </View>

          <View className="mt-3 overflow-hidden rounded-card bg-dark-800">
            <View className="px-3 pt-3">
              <Segmented options={METRICS} value={metric} onChange={setMetric} label={(m) => t(METRIC_LABEL[m])} size="sm" />
            </View>
            <View className="pt-2">
              <TrendChart
                points={points}
                format={(v) => `${Math.round(v * 10) / 10}kg`}
                baseline="auto"
                minSpan={5}
                plotHeight={200}
                valueHeader={t(METRIC_LABEL[metric])}
                singleHint={t('progress.trendSingleHint')}
                empty={<Text className="text-xs text-dark-400">{t('progress.noneInRange')}</Text>}
              />
            </View>
            <View className="flex-row items-start gap-1.5 px-4 pb-3">
              <StarFilledIcon className="mt-0.5 h-3 w-3 text-brand-yellow" />
              <Text className="flex-1 text-[11px] leading-relaxed text-dark-400">
                {metric === 'e1rm' ? t('progress.prNote') : t('progress.metricNote')}
              </Text>
            </View>
          </View>

          <View className="mt-3 flex-row gap-2">
            <StatTile
              value={stats.change != null ? signed(stats.change, ' kg') : '—'}
              label={t('progress.change')}
              accent={stats.change != null && stats.change > 0}
              sub={stats.changePct != null ? signed(stats.changePct, '%') : undefined}
            />
            <StatTile
              value={stats.best ? `${stats.best.e1rm}` : '—'}
              label={t('progress.bestInRange')}
              sub={stats.best ? dayYear(stats.best.at) : undefined}
            />
          </View>
          <View className="mt-2 flex-row gap-2">
            <StatTile value={String(stats.sessions)} label={t('progress.sessions')} sub={t('progress.perWeek', { n: stats.perWeek })} />
            <StatTile value={String(stats.prs)} label={t('progress.prs')} sub={t('progress.prsSub')} />
          </View>

          <Caption className="mt-6">{t('progress.repMaxes')}</Caption>
          <View className="overflow-hidden rounded-card bg-dark-800">
            <View className="flex-row px-4 pb-1.5 pt-3">
              <Text className="w-14 text-xs text-dark-400">{t('progress.repsCol')}</Text>
              <Text className="flex-1 text-xs text-dark-400">{t('progress.doneCol')}</Text>
              <Text className="w-20 text-right text-xs text-dark-400">{t('progress.possibleCol')}</Text>
            </View>
            {reps.map((r) => (
              <View key={r.reps} className="min-h-[44px] flex-row items-center border-t border-dark-700 px-4 py-2">
                <Text className="w-14 text-[15px] font-semibold text-dark-100" style={TABULAR}>{r.reps}RM</Text>
                <View className="flex-1">
                  {r.done ? (
                    <Text className="text-[15px] text-dark-100" style={TABULAR}>
                      {r.done.weight} kg
                      <Text className="text-[13px] text-dark-300">
                        {r.done.reps > r.reps ? ` · ×${r.done.reps}` : ''} · {day(r.done.at)}
                      </Text>
                    </Text>
                  ) : (
                    <Text className="text-[15px] text-dark-400">—</Text>
                  )}
                </View>
                <Text className="w-20 text-right text-[15px] text-dark-300" style={TABULAR}>
                  {r.estimate != null ? `${r.estimate} kg` : '—'}
                </Text>
              </View>
            ))}
            <Text className="px-4 pb-3 pt-2 text-[11px] leading-relaxed text-dark-400">{t('progress.repMaxHint')}</Text>
          </View>

          <Caption className="mt-6">{t('progress.recentSessions')}</Caption>
          <View className="overflow-hidden rounded-card bg-dark-800">
            {history.entries.length === 0 && <Text className="p-4 text-sm text-dark-300">{t('progress.noPlot')}</Text>}
            {history.entries.map((e, i) => (
              <View key={e.sessionId} className={`px-4 py-3 ${i > 0 ? 'border-t border-dark-700' : ''}`}>
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-[15px] font-semibold text-dark-100">
                    {new Date(e.dateTime).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}
                  </Text>
                  {prIds.has(e.sessionId) && <StarFilledIcon className="h-3.5 w-3.5 text-brand-yellow" />}
                  {e.e1rm != null && (
                    <Text className="text-[13px] text-dark-300" style={TABULAR}>
                      {t('progress.est1rmShort')} <Text className="font-semibold text-dark-100">{e.e1rm}</Text>
                    </Text>
                  )}
                </View>
                <Text className="mt-1 text-[15px] leading-5 text-dark-200" style={TABULAR}>{setsLine(e)}</Text>
                {e.notes ? <Text className="mt-1 text-[13px] italic leading-5 text-dark-300">{e.notes}</Text> : null}
              </View>
            ))}
          </View>
          {capped && (
            <Text className="mt-2 px-1 text-[11px] leading-relaxed text-dark-400">
              {t('progress.cappedNote', { n: history.entries.length })}
            </Text>
          )}
        </>
      )}
    </ScrollView>
  )
}
