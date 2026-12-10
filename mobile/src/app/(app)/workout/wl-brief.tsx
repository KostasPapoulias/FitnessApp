import { useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useT } from '../../../i18n'
import { liftName } from '../../../lib/weightlifting'
import { Best, RecentSession } from '../../../services/weightlifting.service'
import { cardExercises } from '../../../lib/liftLog'
import { useLiftLogStore } from '../../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { Exercise } from '../../../types'

const DAY = 24 * 3600 * 1000
/** A last log older than this is flagged: the app may not know what happened since */
const STALE_DAYS = 14

/**
 * Before you lift: per lift, your best, the last session you logged with it,
 * and what a PR would be. Only what was logged is known, so every line is
 * dated and an old last log says so.
 */
export default function Briefing() {
  const { t } = useT()
  const lifts = useWeightliftingStore((s) => s.lifts)
  // Selectors return what's stored as-is: a new [] or .map() here would be a
  // "different" value on every check, and React would re-render forever
  const summary = useWeightliftingStore((s) => s.summary)
  const bests = useMemo(() => summary?.bests ?? [], [summary])
  const recent = useWeightliftingStore((s) => s.recent)
  const draft = useLiftLogStore((s) => s.lifts)
  // Read once when the briefing opens: "days since" doesn't need to tick
  const [now] = useState(() => Date.now())

  // The lifts in today's draft; without one, the ones logged most recently
  const shown: Exercise[] = useMemo(() => {
    if (draft.length > 0) return [...new Map(draft.flatMap(cardExercises).map((e) => [e.id, e])).values()]
    const last = new Map<string, number>()
    for (const b of bests) last.set(b.exerciseId, Math.max(last.get(b.exerciseId) ?? 0, b.date ? Date.parse(b.date) : 0))
    return lifts.filter((l) => last.has(l.id)).sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0)).slice(0, 6)
  }, [draft, bests, lifts])

  const ids = shown.map((e) => e.id).join(',')
  useFocusEffect(
    useCallback(() => {
      if (ids) void useWeightliftingStore.getState().loadRecent(ids.split(','))
    }, [ids]),
  )

  return (
    <ScrollView className="flex-1 bg-dark-900" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-5 pb-10 pt-3">
      <Text className="mb-4 text-xs leading-relaxed text-dark-400">{t('brief.hint')}</Text>
      {shown.length === 0 ? (
        <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
          <Text className="text-sm text-dark-300">{t('brief.empty')}</Text>
        </View>
      ) : (
        <View className="gap-3">
          {shown.map((e) => (
            <BriefCard key={e.id} exercise={e} now={now} last={recent[e.id]} bests={bests.filter((b) => b.exerciseId === e.id)} />
          ))}
        </View>
      )}
    </ScrollView>
  )
}

function BriefCard({
  exercise, now, last, bests,
}: {
  exercise: Exercise
  now: number
  last: RecentSession | undefined
  bests: Best[]
}) {
  const { t, intl } = useT()
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
  const singles = bests.filter((b) => b.reps === 1)
  const best = singles.length ? singles.reduce((a, b) => (b.weight > a.weight ? b : a)) : null
  const daysAgo = last ? Math.floor((now - Date.parse(last.date)) / DAY) : null
  const top = last ? last.sets.reduce((a, b) => (b.weight > a.weight ? b : a), last.sets[0]) : null
  const made = last ? last.sets.reduce((n, s) => n + s.madeReps, 0) : 0
  const reps = last ? last.sets.reduce((n, s) => n + s.reps, 0) : 0

  return (
    <View className="rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
      <Text className="text-base font-extrabold text-dark-100">{liftName(exercise)}</Text>
      {!best && !last ? (
        <Text className="mt-1 text-xs text-dark-400">{t('brief.nothing')}</Text>
      ) : (
        <View className="mt-1.5 gap-1">
          {best && (
            <Text className="text-[13px] text-dark-200">
              {t('brief.best', { kg: best.weight })} <Text className="text-dark-400">· {date(best.date) || t('wl.entered')}</Text>
            </Text>
          )}
          {last && top && (
            <Text className="text-[13px] text-dark-200">
              {t('brief.last', { date: date(last.date), kg: top.weight, reps: top.reps })}{' '}
              <Text className={made < reps ? 'text-brand-red' : 'text-brand-green'}>· {made}/{reps}</Text>
            </Text>
          )}
          {daysAgo != null && daysAgo > STALE_DAYS && (
            <Text className="text-xs text-brand-orange">{t('brief.stale', { n: daysAgo })}</Text>
          )}
          {/* A PR target only for lifts that are maxed (not accessories like a good morning) */}
          {best && exercise.liftMeta?.max && <Text className="text-[13px] font-bold text-brand-teal">{t('brief.pr', { kg: Math.floor(best.weight) + 1 })}</Text>}
        </View>
      )}
    </View>
  )
}
