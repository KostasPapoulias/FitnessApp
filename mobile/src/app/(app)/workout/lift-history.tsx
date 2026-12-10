import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { FeelChip, MadeDot, MissCross, Segmented, StatTile } from '../../../components/lifting/bits'
import { IntensityBars, LiftChart } from '../../../components/lifting/charts'
import { useT } from '../../../i18n'
import { ownMax, pctOf } from '../../../lib/liftLog'
import {
  detailStats, historyLine, HistorySession, inRange, Range, RANGES, sessionMax, weeklyIntensity,
} from '../../../lib/liftStats'
import { FEEL_LABEL, liftName, MAX_NAME, MISS_LABEL, MissReason, pctRef, RECEIVE_LABEL, Receive } from '../../../lib/weightlifting'
import { LiftHistory, weightliftingService } from '../../../services/weightlifting.service'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * One lift over time. The chart shows every session's sets against the max
 * at the time (kg or %); tap a session to see its rows. Then reps by
 * intensity per week, make rate and feel, bests per rep count (and per
 * receive: squat or power), every session, and your cue for the lift.
 */
export default function LiftDetail() {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const { exerciseId, name } = useLocalSearchParams<{ exerciseId: string; name?: string }>()
  const summary = useWeightliftingStore((s) => s.summary)
  const exercise = useWeightliftingStore((s) => s.lifts.find((l) => l.id === exerciseId))
  const [data, setData] = useState<LiftHistory | null>(null)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [range, setRange] = useState<Range>('12W')
  const [mode, setMode] = useState<'kg' | 'pct'>('kg')
  const [selected, setSelected] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  const load = useCallback(
    () =>
      weightliftingService
        .getLiftHistory(exerciseId)
        .then((d) => {
          setData(d)
          setError(false)
        })
        .catch(() => setError(true)),
    [exerciseId],
  )
  useEffect(() => {
    void load()
  }, [load])

  // Which max this lift's % reads from (same family only), and what it is
  const ref = exercise ? pctRef(exercise) : null
  const max = ref?.kind === 'base' ? summary?.maxes[ref.base] ?? null : ownMax(summary?.bests ?? [], exerciseId)
  const currentMax = max?.weight ?? null

  const sessions = useMemo(() => inRange(data?.sessions ?? [], range, now), [data, range, now])
  const shownId = selected && sessions.some((s) => s.sessionId === selected) ? selected : sessions[sessions.length - 1]?.sessionId ?? null
  const shown = sessions.find((s) => s.sessionId === shownId) ?? null
  const weeks = useMemo(() => weeklyIntensity(sessions, currentMax), [sessions, currentMax])
  const stats = useMemo(() => detailStats(sessions, currentMax, now), [sessions, currentMax, now])

  const title = name ?? (exercise ? liftName(exercise) : '')
  const fmt = (iso: string | null | undefined, year = false) =>
    iso ? new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }) : ''
  const srcWord = max ? (max.source === 'estimate' ? t('max.src.estimate') : max.source === 'logged' ? t('max.src.logged') : t('max.src.tested')).toLocaleLowerCase(intl) : ''

  const hasHistory = (data?.sessions.length ?? 0) > 0

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen options={{ title, headerLargeTitle: true }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="px-4 pb-10 pt-1"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load().finally(() => setRefreshing(false))
            }}
            tintColor={colors.teal}
          />
        }
      >
        {/* The max and best reps */}
        <View className="mb-4">
          {max ? (
            <Text className="text-[17px] text-dark-300">
              <Text className="font-semibold text-dark-100">
                {ref?.kind === 'base' && !exercise?.liftMeta?.max ? t('detail.pctOf', { lift: t(MAX_NAME[ref.base]), kg: max.weight }) : t('detail.max', { kg: max.weight })}
              </Text>
              {max.date ? ` · ${fmt(max.date)}` : ''} · {srcWord}
            </Text>
          ) : (
            <Pressable onPress={() => router.push({ pathname: '/workout/wl-maxes', params: ref?.kind === 'base' ? { add: ref.base } : { own: exerciseId, name: title } })}>
              <Text className="text-[17px] font-semibold text-brand-teal">{t('log.addMaxChip')}</Text>
            </Pressable>
          )}
          {data && <BestLine bests={data.bests} />}
          {data && !hasHistory && <Text className="mt-1 text-[15px] text-dark-300">{t('detail.noSessions')}</Text>}
        </View>

        {!data && !error && <ActivityIndicator className="mt-10" color={colors.teal} />}
        {error && !data && (
          <Pressable onPress={load} className="rounded-card border border-brand-red/30 bg-dark-800 p-4">
            <Text className="text-sm text-dark-100">{t('wl.loadError')}</Text>
            <Text className="mt-1 text-xs text-brand-teal">{t('common.tryAgain')}</Text>
          </Pressable>
        )}

        {data && !hasHistory && (
          <View className="items-center rounded-card bg-dark-800 px-6 py-10">
            <Text className="text-center text-[15px] text-dark-300">{t('detail.emptyChart', { lift: title })}</Text>
            <Pressable onPress={() => router.push('/workout/wl-log')} className="mt-4 rounded-btn bg-brand-teal px-5 py-2.5 active:opacity-80">
              <Text className="text-[15px] font-semibold text-black">{t('home.log')}</Text>
            </Pressable>
            <Text className="mt-6 text-center text-xs text-dark-300">{t('detail.emptyHint')}</Text>
          </View>
        )}

        {data && hasHistory && (
          <>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Segmented options={RANGES} value={range} onChange={setRange} size="sm" />
              </View>
              {currentMax != null && (
                <View className="w-24">
                  <Segmented options={['kg', 'pct'] as const} value={mode} onChange={setMode} label={(v) => (v === 'kg' ? 'kg' : '%')} size="sm" />
                </View>
              )}
            </View>

            <View className="mt-3 rounded-card bg-dark-800 px-2 pt-2">
              {sessions.length > 0 ? (
                <LiftChart sessions={sessions} currentMax={currentMax} mode={mode} selected={shownId} onSelect={setSelected} />
              ) : (
                <Text className="p-6 text-center text-sm text-dark-300">{t('detail.noneInRange')}</Text>
              )}
            </View>
            <Legend />

            {shown && <SessionCallout session={shown} max={sessionMax(shown, currentMax)} />}

            {weeks.length > 0 && (
              <View className="mt-4 rounded-card bg-dark-800 p-4">
                <Text className="mb-3 text-[17px] font-semibold text-dark-100">
                  {t('detail.repsByIntensity')} <Text className="text-[13px] font-normal text-dark-300">· {t('detail.perWeek')}</Text>
                </Text>
                <IntensityBars weeks={weeks} />
                <View className="mt-3 flex-row flex-wrap gap-3">
                  {['<70%', '70–79', '80–89', '90%+'].map((label, i) => (
                    <View key={label} className="flex-row items-center gap-1.5">
                      <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors.intensity[i] }} />
                      <Text className="text-xs text-dark-300">{label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View className="mt-4 gap-2">
              <View className="flex-row gap-2">
                <StatTile
                  label={t('detail.makeRate')}
                  value={stats.makeRate ? `${Math.round((stats.makeRate.made / stats.makeRate.tried) * 100)}%` : '—'}
                  sub={stats.makeRate ? t('detail.ofReps', { made: stats.makeRate.made, tried: stats.makeRate.tried }) : t('detail.needMax')}
                />
                <StatTile label={t('detail.heavy4w')} value={String(stats.heavy4w)} sub={t('stat.reps')} />
              </View>
              <View className="flex-row gap-2">
                <StatTile
                  label={t('detail.heaviest')}
                  value={stats.heaviest ? `${stats.heaviest.weight} kg` : '—'}
                  sub={stats.heaviest ? `${stats.heaviest.pct != null ? `${stats.heaviest.pct}% · ` : ''}${fmt(stats.heaviest.date)}` : ''}
                />
                <StatTile
                  label={t('detail.feelHeavy')}
                  value={stats.feelTrend ? `${t(FEEL_LABEL[stats.feelTrend.from])} → ${t(FEEL_LABEL[stats.feelTrend.to])}` : '—'}
                  sub={stats.feelTrend ? t(`detail.trend.${stats.feelTrend.direction}`) : t('detail.feelNeed')}
                />
              </View>
            </View>
          </>
        )}

        {data && data.bests.length > 0 && <Bests bests={data.bests} planned={(exercise?.liftMeta?.receive as Receive | undefined) ?? null} />}

        {data && hasHistory && (
          <>
            <Text className="mb-2 mt-7 text-[22px] font-bold text-dark-100">{t('detail.history')}</Text>
            <View className="overflow-hidden rounded-card bg-dark-800">
              {data.sessions.slice(0, 30).map((s, i) => {
                const misses = s.sets.filter((x) => x.madeReps < x.reps).length
                return (
                  <Pressable
                    key={s.sessionId}
                    onPress={() => {
                      setRange('All')
                      setSelected(s.sessionId)
                    }}
                    className={`flex-row items-center gap-3 px-4 py-3 active:opacity-60 ${i > 0 ? 'border-t border-dark-600' : ''}`}
                  >
                    <View className="min-w-0 flex-1">
                      <Text className="text-[17px] font-semibold text-dark-100">{new Date(s.date).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
                      <Text numberOfLines={1} className="mt-0.5 text-sm text-dark-300">{historyLine(s.sets)}</Text>
                    </View>
                    {misses > 0 && (
                      <View className="flex-row items-center gap-0.5">
                        <MissCross size={10} />
                        <Text className="text-[13px]" style={{ color: colors.miss }}>{misses}</Text>
                      </View>
                    )}
                    {s.feel && <FeelChip feel={s.feel} />}
                  </Pressable>
                )
              })}
            </View>
          </>
        )}

        <CueEditor exerciseId={exerciseId} />
      </ScrollView>
    </View>
  )
}

/** "Best 2RM 82 · 3RM 75" (classic receive) */
function BestLine({ bests }: { bests: LiftHistory['bests'] }) {
  const { t } = useT()
  const top = (reps: number) => Math.max(0, ...bests.filter((b) => b.reps === reps).map((b) => b.weight))
  const two = top(2)
  const three = top(3)
  if (!two && !three) return null
  return (
    <Text className="mt-0.5 text-[15px] text-dark-300">
      {t('detail.best')}
      {two ? <Text> 2RM <Text className="font-semibold text-dark-100">{two}</Text></Text> : null}
      {two && three ? ' ·' : ''}
      {three ? <Text> 3RM <Text className="font-semibold text-dark-100">{three}</Text></Text> : null}
    </Text>
  )
}

function Legend() {
  const { t } = useT()
  const colors = useThemeColors()
  return (
    <View className="mt-2.5 flex-row flex-wrap items-center gap-x-3 gap-y-1.5 px-1">
      {(Object.keys(FEEL_LABEL) as (keyof typeof FEEL_LABEL)[]).map((f) => (
        <View key={f} className="flex-row items-center gap-1">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors.feel[f] }} />
          <Text className="text-xs text-dark-300">{t(FEEL_LABEL[f])}</Text>
        </View>
      ))}
      <View className="flex-row items-center gap-1">
        <MissCross size={9} />
        <Text className="text-xs text-dark-300">{t('detail.miss')}</Text>
      </View>
      <View className="flex-row items-center gap-1">
        <View className="h-0.5 w-3 bg-brand-teal" />
        <Text className="text-xs text-dark-300">max</Text>
      </View>
    </View>
  )
}

/** The picked session: top set, %, feel, misses (and why), then its rows */
function SessionCallout({ session, max }: { session: HistorySession; max: number | null }) {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const made = session.sets.filter((s) => s.madeReps > 0)
  const top = made.length ? made.reduce((a, b) => (b.weight > a.weight ? b : a)) : null
  const misses = session.sets.filter((s) => s.madeReps < s.reps)
  const reasons = [...new Set(misses.map((m) => m.missReason).filter(Boolean))] as MissReason[]
  // Rows with each set's mark, in order
  const rows: { weight: number; reps: number; marks: boolean[] }[] = []
  for (const s of session.sets) {
    const last = rows[rows.length - 1]
    if (last && last.weight === s.weight && last.reps === s.reps) last.marks.push(s.madeReps >= s.reps)
    else rows.push({ weight: s.weight, reps: s.reps, marks: [s.madeReps >= s.reps] })
  }
  return (
    <View className="mt-4 rounded-card border border-dark-500 bg-dark-800 px-4 py-3">
      <Text className="text-[15px] leading-5 text-dark-300">
        <Text className="font-semibold text-dark-100">{new Date(session.date).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
        {top ? <Text> · {t('detail.top')} <Text className="font-semibold text-dark-100">{top.weight} × {top.reps}</Text></Text> : null}
        {top && max ? ` · ${pctOf(top.weight, max)}%` : ''}
        {session.feel ? <Text style={{ color: colors.feel[session.feel] }} className="font-semibold"> · {t(FEEL_LABEL[session.feel])}</Text> : null}
        {misses.length > 0 ? (
          <Text style={{ color: colors.miss }}>
            {' · '}{t('detail.misses', { n: misses.length })}{reasons.length ? ` (${reasons.map((r) => t(MISS_LABEL[r]).toLocaleLowerCase(intl)).join(', ')})` : ''}
          </Text>
        ) : null}
      </Text>
      <View className="mt-2">
        {rows.map((r, i) => (
          <View key={i} className={`h-[38px] flex-row items-center ${i > 0 ? 'border-t border-dark-600' : ''}`}>
            <Text className="w-14 text-[17px] font-bold text-dark-100">{r.weight}</Text>
            <Text className="flex-1 text-[15px] text-dark-100">× {r.reps}{r.marks.length > 1 ? ` × ${r.marks.length}` : ''}</Text>
            <Text className="w-12 text-right text-sm text-dark-300">{max ? `${pctOf(r.weight, max)}%` : '—'}</Text>
            <View className="w-16 flex-row items-center justify-end gap-1">
              {r.marks.map((ok, n) => (ok ? <MadeDot key={n} size={9} /> : <MissCross key={n} size={10} />))}
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

/** 1RM, 2RM, 3RM… for the classic receive, or power */
function Bests({ bests, planned }: { bests: LiftHistory['bests']; planned: Receive | null }) {
  const { t, intl } = useT()
  const receives = [...new Set(bests.map((b) => b.variant.split('|')[1] || ''))]
  const options = receives.filter(Boolean) as Receive[]
  const [receive, setReceive] = useState<string>(planned && receives.includes(planned) ? planned : receives[0] ?? '')
  const rows = bests.filter((b) => (b.variant.split('|')[1] || '') === receive).sort((a, b) => a.reps - b.reps).slice(0, 5)
  return (
    <View className="mt-4 rounded-card bg-dark-800 px-4 pb-1 pt-3.5">
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-[17px] font-semibold text-dark-100">{t('detail.bests')}</Text>
        {options.length > 1 && (
          <View className="w-44">
            <Segmented options={options} value={receive as Receive} onChange={setReceive} label={(r) => t(RECEIVE_LABEL[r])} size="sm" />
          </View>
        )}
      </View>
      {rows.map((b, i) => (
        <View key={b.reps} className={`h-[46px] flex-row items-center ${i > 0 ? 'border-t border-dark-600' : ''}`}>
          <Text className="w-14 text-[15px] text-dark-300">{b.reps}RM</Text>
          <Text className="flex-1 text-[22px] font-bold text-dark-100">
            {b.weight} <Text className="text-[13px] font-normal text-dark-300">kg</Text>
          </Text>
          <Text className="text-[15px] text-dark-300">
            {b.source === 'record' ? t('wl.entered') : b.date ? new Date(b.date).toLocaleDateString(intl, { day: 'numeric', month: 'short' }) : ''}
          </Text>
        </View>
      ))}
    </View>
  )
}

/** Your one reminder for this lift */
function CueEditor({ exerciseId }: { exerciseId: string }) {
  const { t } = useT()
  const colors = useThemeColors()
  const saved = useWeightliftingStore((s) => s.summary?.cues?.[exerciseId] ?? '')
  const [text, setText] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const value = text ?? saved

  const save = async () => {
    setState('saving')
    try {
      await weightliftingService.setCue(exerciseId, value)
      await useWeightliftingStore.getState().load()
      setText(null)
      setState('saved')
    } catch {
      setState('error')
    }
  }

  return (
    <View className="mt-7 rounded-card bg-dark-800 px-4 py-3">
      <Text className="text-[13px] uppercase tracking-[0.6px] text-dark-300">{t('cue.title')}</Text>
      <Text className="mt-0.5 text-xs text-dark-300">{t('cue.hint')}</Text>
      <TextInput
        value={value}
        onChangeText={(v) => {
          setText(v)
          setState('idle')
        }}
        placeholder={t('cue.placeholder')}
        placeholderTextColor={colors.neutral[400]}
        maxLength={120}
        className="mt-2 rounded-[10px] bg-dark-700 px-3 py-2.5 text-[15px] text-dark-100"
      />
      {text != null && text !== saved && (
        <Pressable onPress={save} disabled={state === 'saving'} className="mt-2 items-center rounded-btn bg-brand-teal py-2.5 active:opacity-80">
          <Text className="text-[15px] font-semibold text-black">{state === 'saving' ? t('common.saving') : t('cue.save')}</Text>
        </Pressable>
      )}
      {state === 'saved' && <Text className="mt-2 text-xs font-semibold text-brand-teal">{t('cue.saved')}</Text>}
      {state === 'error' && <Text className="mt-2 text-xs font-semibold text-brand-red">{t('common.saveError')}</Text>}
    </View>
  )
}
