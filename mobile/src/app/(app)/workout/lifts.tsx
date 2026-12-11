import { router, Stack, useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { Caption, StatTile } from '../../../components/lifting/bits'
import { Sparkline } from '../../../components/lifting/charts'
import { ChevronRightIcon } from '../../../components/icons'
import { useT } from '../../../i18n'
import { ownMax, totalSets } from '../../../lib/liftLog'
import { daysAgo, liftLines, maxDelta, sessionLines, thisWeek } from '../../../lib/liftStats'
import { inLiftList, LIFT_BASES, liftName, MAX_NAME, pctRef } from '../../../lib/weightlifting'
import { useLiftLogStore } from '../../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * Weightlifting home. Sessions are logged after training, so the main action
 * is "Log session". Above it, your maxes; below, this week, each lift's last
 * top set and trend, and the last sessions. The briefing, insights, the mock
 * meet and the warm-up button stay at the bottom.
 *
 * Everything here is worked out on the phone (lib/liftStats.ts) from two
 * requests: the summary (maxes, bests) and the overview (180 days of sessions).
 */
export default function WeightliftingHome() {
  const { t, tn, intl } = useT()
  const { teal } = useThemeColors()
  const summary = useWeightliftingStore((s) => s.summary)
  const lifts = useWeightliftingStore((s) => s.lifts)
  const overview = useWeightliftingStore((s) => s.overview)
  const draft = useLiftLogStore((s) => s.lifts)
  const warmupFab = useLiftLogStore((s) => s.warmupFab)
  const [refreshing, setRefreshing] = useState(false)
  // Read once per render pass for "2d ago": it doesn't need to tick
  const [now] = useState(() => new Date())

  useFocusEffect(
    useCallback(() => {
      void useWeightliftingStore.getState().loadAll()
    }, []),
  )

  const byId = useMemo(() => new Map(lifts.map((l) => [l.id, l])), [lifts])
  // A lift's current max for its %: same family only (see pctRef)
  const currentMax = useCallback(
    (exerciseId: string) => {
      const e = byId.get(exerciseId)
      if (!e) return null
      const ref = pctRef(e)
      return ref.kind === 'base' ? summary?.maxes[ref.base]?.weight ?? null : ownMax(summary?.bests ?? [], exerciseId)?.weight ?? null
    },
    [byId, summary],
  )

  const sessions = useMemo(() => overview ?? [], [overview])
  const week = useMemo(() => thisWeek(sessions, now, currentMax), [sessions, now, currentMax])
  // Lifts you hid (or an exercise you removed) leave the list; their sessions stay below
  const lines = useMemo(
    () => liftLines(sessions, currentMax).filter((l) => {
      const e = byId.get(l.exerciseId)
      return e != null && inLiftList(e, summary?.list)
    }).slice(0, 8),
    [sessions, currentMax, byId, summary],
  )
  const maxCards = LIFT_BASES.filter((b) => summary?.maxes[b])
  const sets = totalSets(draft)

  const ago = (date: string) => {
    const d = daysAgo(date, now)
    return d <= 0 ? t('ago.today') : d < 14 ? t('ago.days', { n: d }) : t('ago.weeks', { n: Math.round(d / 7) })
  }
  const month = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intl, { month: 'short' }) : '')

  return (
    <ScrollView
      className="flex-1 bg-dark-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-10 pt-1"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={teal}
          onRefresh={() => {
            setRefreshing(true)
            useWeightliftingStore.getState().loadAll().finally(() => setRefreshing(false))
          }}
        />
      }
    >
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/workout/wl-maxes')} hitSlop={10}>
              <Text className="text-[17px] text-brand-teal">{t('home.maxes')}</Text>
            </Pressable>
          ),
        }}
      />

      {/* Your maxes; an estimate is dashed */}
      {maxCards.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4 pb-4">
          {maxCards.map((b) => {
            const m = summary!.maxes[b]!
            const est = m.source === 'estimate'
            const delta = est ? null : maxDelta(summary?.maxHistory?.[b])
            return (
              <Pressable
                key={b}
                onPress={() => router.push('/workout/wl-maxes')}
                className={`w-32 rounded-card p-3 active:opacity-70 ${est ? 'border border-dashed border-dark-500' : 'border border-dark-600 bg-dark-800'}`}
              >
                <Text numberOfLines={1} className="text-[13px] text-dark-300">{t(MAX_NAME[b])}</Text>
                <Text className="mt-1 text-[30px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                  {m.weight}<Text className="text-[15px] font-normal text-dark-300"> kg</Text>
                </Text>
                <Text numberOfLines={1} className={`mt-1 text-xs ${delta && delta.delta > 0 ? 'text-brand-teal' : 'text-dark-300'}`}>
                  {est
                    ? t('home.est')
                    : delta && delta.delta > 0
                      ? t('home.upSince', { kg: delta.delta, month: month(delta.since) })
                      : delta?.since
                        ? t('home.since', { month: month(delta.since) })
                        : ''}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      )}

      <View className="px-4">
        {summary && !summary.experience && (
          <Pressable onPress={() => router.push('/workout/wl-setup')} className="mb-3 rounded-card border border-brand-teal/40 bg-brand-teal/10 px-4 py-3.5 active:opacity-80">
            <Text className="text-sm font-bold text-dark-100">{t('wl.setupTitle')}</Text>
            <Text className="mt-1 text-xs leading-relaxed text-dark-300">{t('hub.setupPrompt')}</Text>
          </Pressable>
        )}

        {/* The main action */}
        <Pressable onPress={() => router.push('/workout/wl-log')} className="h-[52px] flex-row items-center justify-center gap-2 rounded-card bg-brand-teal active:opacity-80">
          <Text className="text-[22px] font-semibold leading-6 text-black">+</Text>
          <Text className="text-[17px] font-semibold text-black">{draft.length > 0 ? t('hub.continueLog') : t('home.log')}</Text>
        </Pressable>
        {draft.length > 0 && (
          <Text className="mt-1.5 text-center text-xs text-dark-300">{t('hub.draft', { lifts: draft.length, sets: tn('calendar.sets', sets) })}</Text>
        )}

        <View className="mt-6 gap-2">
          <Caption>{t('home.week')}</Caption>
          <View className="flex-row gap-2">
            <StatTile value={String(week.sessions)} label={t('home.sessions')} />
            <StatTile value={String(week.reps)} label={t('stat.reps')} />
            <StatTile value={String(week.heavy)} label={t('stat.heavy')} accent />
          </View>
        </View>

        {lines.length > 0 && (
          <>
            <View className="mb-2 mt-7 flex-row items-baseline justify-between">
              <Text className="text-[22px] font-bold text-dark-100">{t('home.lifts')}</Text>
              <Pressable onPress={() => router.push('/workout/wl-list')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('list.title')}>
                <Text className="text-[17px] text-brand-teal">{t('list.edit')}</Text>
              </Pressable>
            </View>
            <View className="overflow-hidden rounded-card bg-dark-800">
              {lines.map((l, i) => {
                const e = byId.get(l.exerciseId)
                if (!e) return null
                return (
                  <Pressable
                    key={l.exerciseId}
                    onPress={() => router.push({ pathname: '/workout/lift-history', params: { exerciseId: l.exerciseId, name: liftName(e) } })}
                    className={`min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:opacity-60 ${i > 0 ? 'border-t border-dark-600' : ''}`}
                  >
                    <View className="min-w-0 flex-1">
                      <Text numberOfLines={1} className="text-[17px] font-semibold text-dark-100">{liftName(e)}</Text>
                      <Text className="mt-0.5 text-[15px] text-dark-300">
                        <Text className="font-semibold text-dark-100">{l.top.weight} × {l.top.reps}</Text>
                        {l.pct != null ? ` · ${l.pct}%` : ''} · {ago(l.lastDate)}
                      </Text>
                    </View>
                    <Sparkline values={l.trend} />
                    <ChevronRightIcon className="h-4 w-4 text-dark-400" />
                  </Pressable>
                )
              })}
            </View>
          </>
        )}

        {sessions.length > 0 && (
          <>
            <Text className="mb-2 mt-7 text-[22px] font-bold text-dark-100">{t('home.recent')}</Text>
            <View className="gap-2">
              {sessions.slice(0, 5).map((s) => (
                <View key={s.sessionId} className="rounded-card bg-dark-800 px-4 py-3.5">
                  <Text className="text-[17px] font-semibold text-dark-100">
                    {new Date(s.date).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}
                    {s.rpe != null && <Text className="font-normal text-dark-300"> · RPE {s.rpe}</Text>}
                  </Text>
                  <Text className="mt-1 text-sm leading-5 text-dark-300">
                    {sessionLines(s).map((line, i) => (
                      <Text key={i}>
                        {i > 0 ? ' · ' : ''}
                        {line.exerciseIds.map((id) => (byId.get(id) ? liftName(byId.get(id)!) : '?')).join(' + ')}{' '}
                        <Text className="text-dark-100">{line.row.weight}×{line.row.reps}{line.row.sets > 1 ? `×${line.row.sets}` : ''}</Text>
                      </Text>
                    ))}
                  </Text>
                  {s.note ? <Text numberOfLines={2} className="mt-1 text-[13px] italic text-dark-300">{s.note}</Text> : null}
                </View>
              ))}
            </View>
          </>
        )}

        <View className="mt-7 overflow-hidden rounded-card bg-dark-800">
          {[
            { label: t('brief.title'), sub: t('hub.briefSub'), to: '/workout/wl-brief' as const },
            { label: t('ins.title'), sub: t('ins.entrySub'), to: '/workout/wl-insights' as const },
            { label: t('meet.title'), sub: t('meet.entrySub'), to: '/workout/wl-meet' as const },
            { label: t('wl.setupTitle'), sub: t('hub.recordsSub'), to: '/workout/wl-setup' as const },
          ].map((item, i) => (
            <Pressable
              key={item.to}
              onPress={() => router.push(item.to)}
              className={`flex-row items-center gap-3 px-4 py-3 active:opacity-60 ${i > 0 ? 'border-t border-dark-600' : ''}`}
            >
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-dark-100">{item.label}</Text>
                <Text className="mt-0.5 text-xs text-dark-300">{item.sub}</Text>
              </View>
              <ChevronRightIcon className="h-4 w-4 text-dark-400" />
            </Pressable>
          ))}
        </View>

        {!warmupFab && (
          <Pressable onPress={() => useLiftLogStore.getState().setWarmupFab(true)} className="mt-6 items-center py-2">
            <Text className="text-xs font-semibold text-brand-teal">{t('hub.showWarmup')}</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  )
}
