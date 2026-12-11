import { router, Stack } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { ChevronRightIcon, ExpandIcon, StarFilledIcon } from '../../../components/icons'
import { TrendChart } from '../../../components/progress/TrendChart'
import { VolumeBars } from '../../../components/progress/VolumeBars'
import { MessageKey, useT } from '../../../i18n'
import { fatigueBand } from '../../../lib/fatigueColors'
import { progressService } from '../../../services/progress.service'
import { useThemeColors } from '../../../theme/useThemeColors'
import { E1rmPoint, MuscleFatigueHistory, ProgressSummary, StrengthEntry } from '../../../types'

/**
 * Progress: strength estimates, weekly volume and per-muscle fatigue history,
 * in three tabs. Ported from frontend/src/pages/Progress.tsx.
 *
 * Changes for React Native:
 * - The title and back button are the stack's native header (as in History).
 * - Pull down to refresh.
 * - Fatigue colours come from the theme palette instead of fixed hex values.
 */

type Tab = 'Strength' | 'Volume' | 'Recovery'
type T = ReturnType<typeof useT>

/** "3 days ago". A plain function: Date.now() isn't allowed in render code. */
const fmtAgo = (iso: string | null, t: T['t']) => {
  if (!iso) return t('progress.agoNever')
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (days <= 0) return t('progress.agoToday')
  if (days === 1) return t('progress.agoYesterday')
  if (days < 14) return t('progress.agoDays', { n: days })
  if (days < 60) return t('progress.agoWeeks', { n: Math.floor(days / 7) })
  return t('progress.agoMonths', { n: Math.floor(days / 30) })
}

/** Tab values stay in English (internal state); only the label is translated. */
const TABS: { value: Tab; label: MessageKey }[] = [
  { value: 'Strength', label: 'progress.tabStrength' },
  { value: 'Volume', label: 'progress.tabVolume' },
  { value: 'Recovery', label: 'progress.tabRecovery' },
]

const TABULAR = { fontVariant: ['tabular-nums' as const] }

export default function Progress() {
  const { t } = useT()
  const [tab, setTab] = useState<Tab>('Strength')
  const [summary, setSummary] = useState<ProgressSummary | null>(null)
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const { teal } = useThemeColors()

  // State is only set when the request settles (React's lint rule against
  // setting state directly inside an effect)
  const load = useCallback(
    () =>
      progressService
        .getSummary()
        .then((data) => {
          setSummary(data)
          setStatus('ready')
        })
        .catch(() => setStatus((s) => (s === 'ready' ? s : 'error'))),
    []
  )

  useEffect(() => {
    void load()
  }, [load])

  const refresh = () => {
    setIsRefreshing(true)
    void load().finally(() => setIsRefreshing(false))
  }

  return (
    <ScrollView
      className="flex-1 bg-dark-900"
      // Clear of the tab bar (iOS pads only what it's asked to)
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="px-4 pb-8 pt-3"
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={teal} />}
    >
      <Stack.Screen options={{ title: t('progress.title') }} />

      {/* Tabs */}
      <View className="mb-4 flex-row gap-2">
        {TABS.map((item) => (
          <Pressable
            key={item.value}
            onPress={() => setTab(item.value)}
            className={`flex-1 items-center rounded-btn py-2 ${
              tab === item.value ? 'bg-brand-teal' : 'border border-dark-600 bg-dark-800'
            }`}
          >
            <Text className={`text-xs font-semibold ${tab === item.value ? 'text-black' : 'text-dark-300'}`}>
              {t(item.label)}
            </Text>
          </Pressable>
        ))}
      </View>

      {status === 'loading' && (
        <View className="gap-3">
          <View className="h-24 rounded-card bg-dark-800" />
          <View className="h-40 rounded-card bg-dark-800" />
        </View>
      )}

      {status === 'error' && (
        <View className="rounded-card border border-brand-red/30 bg-dark-800 p-4">
          <Text className="text-sm text-dark-100">{t('progress.loadError')}</Text>
        </View>
      )}

      {status === 'ready' && summary && (
        <>
          {tab === 'Strength' && <StrengthTab entries={summary.strength} />}
          {tab === 'Volume' && (
            <>
              <VolumeBars
                weeks={summary.volume.weeks}
                thisWeek={summary.volume.thisWeek}
                previousWeek={summary.volume.previousWeek}
              />
              <Text className="mt-3 px-1 text-[11px] leading-relaxed text-dark-400">
                {summary.volume.activeWeeks === 0
                  ? t('progress.volumeEmpty')
                  : t('progress.volumeActive', {
                      active: summary.volume.activeWeeks,
                      total: summary.volume.weeks.length,
                    })}
              </Text>
            </>
          )}
          {tab === 'Recovery' && <RecoveryTab muscles={summary.muscles} />}
        </>
      )}
    </ScrollView>
  )
}

/** The header of an expandable card: name and stats left, a big number and a turning "›" right. */
function CardHeader({
  title,
  subtitle,
  value,
  valueColor,
  valueLabel,
  isOpen,
  onPress,
}: {
  title: string
  subtitle: string
  value: React.ReactNode
  valueColor?: string
  valueLabel: string
  isOpen: boolean
  onPress: () => void
}) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center justify-between gap-3 px-4 py-3 active:bg-dark-700">
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-sm font-semibold text-dark-100">
          {title}
        </Text>
        <Text className="mt-0.5 text-xs text-dark-400">{subtitle}</Text>
      </View>
      <View className="flex-row items-center gap-2">
        <View className="items-end">
          <Text
            className={`text-lg font-bold ${valueColor ? '' : 'text-brand-teal'}`}
            style={[TABULAR, valueColor ? { color: valueColor } : null]}
          >
            {value}
          </Text>
          <Text className="mt-0.5 text-[10px] text-dark-400">{valueLabel}</Text>
        </View>
        {/* Points down when open (the web's rotate-90) */}
        <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
          <ChevronRightIcon className="h-4 w-4 text-dark-400" />
        </View>
      </View>
    </Pressable>
  )
}

function EmptyCard({ title, body }: { title: string; body: string }) {
  return (
    <View className="rounded-card border border-dark-600 bg-dark-800 p-5">
      <Text className="text-sm font-semibold text-dark-100">{title}</Text>
      <Text className="mt-2 text-xs leading-relaxed text-dark-300">{body}</Text>
    </View>
  )
}

/** Exercises with a strength estimate, best first; each series is fetched when first opened. */
function StrengthTab({ entries }: { entries: StrengthEntry[] }) {
  const { t, tn } = useT()
  const [openId, setOpenId] = useState<string | null>(null)
  const [series, setSeries] = useState<Record<string, E1rmPoint[]>>({})
  const [loadingId, setLoadingId] = useState<string | null>(null)

  const toggle = (entry: StrengthEntry) => {
    if (openId === entry.exerciseId) {
      setOpenId(null)
      return
    }
    setOpenId(entry.exerciseId)
    if (series[entry.exerciseId]) return // already fetched

    setLoadingId(entry.exerciseId)
    progressService
      .getExerciseSeries(entry.exerciseId)
      .then((points) => setSeries((prev) => ({ ...prev, [entry.exerciseId]: points })))
      .catch(() => setSeries((prev) => ({ ...prev, [entry.exerciseId]: [] })))
      .finally(() => setLoadingId(null))
  }

  // The detail sheet slides up over this screen (see exercise-progress.tsx)
  const openDetails = (entry: StrengthEntry) =>
    router.push({ pathname: '/exercise-progress', params: { exerciseId: entry.exerciseId, name: entry.exerciseName } })

  if (entries.length === 0) {
    return <EmptyCard title={t('progress.strengthEmptyTitle')} body={t('progress.strengthEmptyBody')} />
  }

  return (
    <View className="gap-2">
      <Text className="px-1 text-[11px] leading-relaxed text-dark-400">{t('progress.strengthIntro')}</Text>

      {entries.map((entry) => {
        const isOpen = openId === entry.exerciseId
        const points = series[entry.exerciseId]

        return (
          <View key={entry.exerciseId} className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
            <CardHeader
              title={entry.exerciseName}
              subtitle={tn('progress.sessionsAndLast', entry.sessionCount, { ago: fmtAgo(entry.lastPerformedAt, t) })}
              value={
                <>
                  {entry.e1rm}
                  <Text className="text-xs font-semibold text-dark-300"> kg</Text>
                </>
              }
              valueLabel={t('progress.est1rmShort')}
              isOpen={isOpen}
              onPress={() => toggle(entry)}
            />

            {isOpen && (
              <View className="border-t border-dark-700">
                {loadingId === entry.exerciseId ? (
                  <View className="m-3 h-32 rounded bg-dark-700" />
                ) : points && points.length > 0 ? (
                  <>
                    {/* Actual values, not best-so-far, so a decline is visible; PRs are ringed */}
                    <TrendChart
                      points={points.map((p) => ({
                        at: p.at,
                        value: p.e1rm,
                        marked: p.isPr,
                        detail: p.bestSet ? `${p.bestSet.weight}kg × ${p.bestSet.reps}` : undefined,
                      }))}
                      format={(v) => `${v}kg`}
                      baseline="auto"
                      minSpan={5}
                      valueHeader={t('progress.est1rmHeader')}
                      singleHint={t('progress.trendSingleHint')}
                      // A tap opens the details; a drag still reads the values
                      onPress={() => openDetails(entry)}
                    />
                    <View className="flex-row items-start gap-1.5 px-4 pb-3">
                      <StarFilledIcon className="mt-0.5 h-3 w-3 text-brand-yellow" />
                      <Text className="flex-1 text-[11px] leading-relaxed text-dark-400">{t('progress.prNote')}</Text>
                    </View>
                    {/* The same sheet, for anyone who doesn't think to tap the chart */}
                    <Pressable
                      onPress={() => openDetails(entry)}
                      accessibilityRole="button"
                      className="flex-row items-center justify-between border-t border-dark-700 px-4 py-3 active:bg-dark-700"
                    >
                      <Text className="text-sm font-semibold text-brand-teal">{t('progress.details')}</Text>
                      <ExpandIcon className="h-4 w-4 text-brand-teal" />
                    </Pressable>
                  </>
                ) : (
                  <Text className="px-4 py-3 text-xs text-dark-400">{t('progress.noPlot')}</Text>
                )}
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}

/**
 * Per-muscle fatigue over 30 days, heaviest first. A replay of the decay
 * curve, so the last point matches the body map.
 */
function RecoveryTab({ muscles }: { muscles: MuscleFatigueHistory[] }) {
  const { t, tn } = useT()
  const { fatigue } = useThemeColors()
  const [openId, setOpenId] = useState<string | null>(null)

  const busiest = useMemo(() => muscles.slice(0, 3), [muscles])

  if (muscles.length === 0) {
    return <EmptyCard title={t('progress.recoveryEmptyTitle')} body={t('progress.recoveryEmptyBody')} />
  }

  return (
    <View className="gap-2">
      <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="text-xs uppercase tracking-wider text-dark-300">{t('progress.carryingMost')}</Text>
        <Text className="mt-1.5 text-sm leading-relaxed text-dark-100">
          {t('progress.last30', { muscles: busiest.map((m) => m.muscleName).join(', ') })}
        </Text>
        <Text className="mt-2 text-[11px] leading-relaxed text-dark-400">{t('progress.avgNote')}</Text>
      </View>

      {muscles.map((muscle) => {
        const isOpen = openId === muscle.muscleId
        const current = muscle.points[muscle.points.length - 1]?.level ?? 0

        return (
          <View key={muscle.muscleId} className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
            <CardHeader
              title={muscle.muscleName}
              subtitle={tn('progress.muscleStats', muscle.hits.length, {
                avg: muscle.averageLevel,
                peak: muscle.peakLevel,
              })}
              // Colour is never the only cue: the number is there too
              value={`${current}%`}
              valueColor={fatigue[fatigueBand(current)]}
              valueLabel={t('progress.now')}
              isOpen={isOpen}
              onPress={() => setOpenId(isOpen ? null : muscle.muscleId)}
            />

            {isOpen && (
              <View className="border-t border-dark-700">
                {/* Fixed 0–100 scale, so a quiet month doesn't look like a hard one */}
                <TrendChart
                  points={muscle.points.map((p) => ({ at: p.at, value: p.level }))}
                  format={(v) => `${v}%`}
                  color={fatigue[fatigueBand(muscle.peakLevel)]}
                  baseline="zero"
                  ceiling={100}
                  valueHeader={t('progress.fatigueHeader')}
                />
                <Text className="px-4 pb-3 text-[11px] leading-relaxed text-dark-400">{t('progress.recoveryNote')}</Text>
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}
