import { router } from 'expo-router'
import { useMemo } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { apiErrorMessage } from '../../lib/apiError'
import { fatigueBand } from '../../lib/fatigueColors'
import { fmtTime } from '../../lib/workout'
import { DayDetail, DayExercise, DaySession, DaySummary } from '../../services/calendar.service'
import { useAuthStore } from '../../store/useAuthStore'
import { useCalendarStore } from '../../store/useCalendarStore'
import { useThemeColors } from '../../theme/useThemeColors'
import { ChevronLeftIcon, ChevronRightIcon, ModalityIcon, NoteIcon, TrashIcon } from '../icons'
import { MuscleMap } from '../muscle/MuscleMap'
import { FeelChip } from '../lifting/bits'
import { FormatTag, scoreText } from '../wod/bits'

/** The dot under a trained day: the session's intensity, in the app's status colours */
const DOT: Record<DaySummary['intensity'], string> = {
  rest: 'bg-dark-600',
  low: 'bg-brand-green',
  medium: 'bg-brand-yellow',
  high: 'bg-brand-red',
}

/** Monday first, as calendars are read in Greece and most of Europe (1 Jan 2024 was a Monday) */
const weekdayNames = (intl: string) =>
  Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(intl, { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)))

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Month: the month's totals, the grid (a dot per trained day, coloured by
 * intensity) and, under it, the selected day: a body map of the fatigue it
 * left, its totals, and each session's exercises. Tapping an exercise opens
 * its sets in a sheet (calendar/exercise).
 */
export function MonthTab() {
  const { t, num, intl } = useT()
  const { teal } = useThemeColors()
  const { month, year, days, monthLoading, selectedDate, day, dayLoading } = useCalendarStore()
  const { showMonth, selectDate } = useCalendarStore.getState()

  const today = new Date()
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  const names = useMemo(() => weekdayNames(intl), [intl])

  // The grid: blanks before the 1st (Monday-first), then the days, padded to whole weeks
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month, 0).getDate()
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]
  while (cells.length % 7 !== 0) cells.push(null)

  const trained = Object.keys(days).length
  const volume = Object.values(days).reduce((sum, d) => sum + (d.totalVolume ?? 0), 0)
  const consistency = Math.round((trained / daysInMonth) * 100)

  const step = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1)
    void selectDate(null)
    void showMonth(d.getMonth() + 1, d.getFullYear())
  }

  return (
    <View>
      <View className="flex-row gap-2">
        {[
          { value: String(trained), label: t('calendar.workouts'), tone: 'text-brand-teal' },
          { value: `${volume >= 1000 ? `${num(volume / 1000)}k` : Math.round(volume)} kg`, label: t('calendar.volume'), tone: 'text-dark-100' },
          { value: `${consistency}%`, label: t('calendar.consistency'), tone: 'text-brand-green' },
        ].map((s) => (
          <View key={s.label} className="flex-1 rounded-card border border-dark-600 bg-dark-800 px-2.5 py-2.5">
            <Text className={`text-lg font-extrabold ${s.tone}`} style={{ fontVariant: ['tabular-nums'] }}>{s.value}</Text>
            <Text className="mt-0.5 text-[10px] text-dark-300">{s.label}</Text>
          </View>
        ))}
      </View>

      <View className="mb-2 mt-5 flex-row items-center justify-between">
        <Pressable onPress={() => step(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="‹"
          className="h-9 w-9 items-center justify-center rounded-full border border-dark-600 bg-dark-800 active:opacity-60">
          <ChevronLeftIcon className="h-4 w-4 text-dark-100" />
        </Pressable>
        <Text className="text-lg font-bold capitalize text-dark-100">
          {new Intl.DateTimeFormat(intl, { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1))}
        </Text>
        <Pressable onPress={() => step(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="›"
          className="h-9 w-9 items-center justify-center rounded-full border border-dark-600 bg-dark-800 active:opacity-60">
          <ChevronRightIcon className="h-4 w-4 text-dark-100" />
        </Pressable>
      </View>

      <View className="flex-row">
        {names.map((n, i) => (
          <Text key={i} style={{ width: `${100 / 7}%` }} className="py-1 text-center text-xs font-medium text-dark-400">{n}</Text>
        ))}
      </View>
      <View className="flex-row flex-wrap" style={{ opacity: monthLoading ? 0.5 : 1 }}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%` }} className="h-11" />
          const key = `${year}-${pad(month)}-${pad(d)}`
          const data = days[key]
          const selected = selectedDate === key
          const isToday = key === todayKey
          return (
            <View key={i} style={{ width: `${100 / 7}%` }} className="h-11 p-0.5">
              <Pressable
                // Tapping the selected day again closes it
                onPress={() => void selectDate(selected ? null : key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className={`flex-1 items-center justify-center rounded-lg active:opacity-60 ${
                  selected ? 'border border-brand-teal bg-brand-teal/20'
                    : isToday ? 'border border-dark-500 bg-dark-700'
                      : data ? 'bg-dark-800' : ''}`}
              >
                <Text className={`text-xs font-semibold ${selected ? 'text-brand-teal' : data || isToday ? 'text-dark-100' : 'text-dark-400'}`}>{d}</Text>
                {data ? <View className={`mt-0.5 h-1.5 w-1.5 rounded-full ${DOT[data.intensity]}`} /> : null}
              </Pressable>
            </View>
          )
        })}
      </View>

      <View className="mt-2 flex-row items-center justify-center gap-3">
        <Text className="text-[11px] text-dark-400">{t('calendar.intensityRest')}</Text>
        {(['low', 'medium', 'high'] as const).map((k) => <View key={k} className={`h-2 w-2 rounded-full ${DOT[k]}`} />)}
        <Text className="text-[11px] text-dark-400">{t('calendar.intensityHigh')}</Text>
      </View>

      <View className="mt-5">
        {!selectedDate ? (
          <Text className="py-10 text-center text-sm text-dark-400">{t('calendar.tapDay')}</Text>
        ) : dayLoading ? (
          <ActivityIndicator className="mt-8" color={teal} />
        ) : !day ? (
          <Text className="py-8 text-center text-sm text-dark-400">{t('calendar.noWorkout')}</Text>
        ) : (
          <DayView date={selectedDate} day={day} />
        )}
      </View>
    </View>
  )
}

function DayView({ date, day }: { date: string; day: DayDetail }) {
  const { t, tn, num, intl } = useT()
  const { fatigue } = useThemeColors()
  const gender = useAuthStore((s) => s.user?.profile?.gender ?? null)
  const levels = useMemo(
    () => Object.fromEntries(day.fatigueSnapshot.map((f) => [f.muscleName, f.fatigueLevelAfter])),
    [day],
  )
  const top = [...day.fatigueSnapshot].sort((a, b) => b.fatigueLevelAfter - a.fatigueLevelAfter)
  const [y, m, d] = date.split('-').map(Number)

  const duration = (sec: number) => {
    if (sec < 60) return t('calendar.underMinute')
    const min = Math.floor(sec / 60)
    return min < 60 ? t('calendar.minutes', { count: min }) : t('calendar.hoursMinutes', { hours: Math.floor(min / 60), minutes: min % 60 })
  }

  const deleteSession = (id: string, label: string) =>
    Alert.alert(t('calendar.deleteTitle', { label }), t('calendar.deleteBody'), [
      { text: t('common.keepIt'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          useCalendarStore.getState().deleteSession(id).catch((err) =>
            Alert.alert(apiErrorMessage(err, t('calendar.deleteSessionFailed'), t('common.offline')))),
      },
    ])

  return (
    <View className="gap-4">
      <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="mb-3 text-xs uppercase tracking-wider text-dark-300">
          {new Date(y, m - 1, d).toLocaleDateString(intl, { weekday: 'long', day: 'numeric', month: 'long' })}
        </Text>
        <View className="flex-row gap-3">
          {/* The fatigue the day left, front and back */}
          <View className="flex-row gap-1">
            <MuscleMap side="front" gender={gender} height={104} levels={levels} />
            <MuscleMap side="back" gender={gender} height={104} levels={levels} />
          </View>
          <View className="flex-1 justify-between">
            <Text className="text-base font-bold text-dark-100">{tn('calendar.exerciseWorkout', day.session.exerciseCount)}</Text>
            {[
              [t('calendar.volume'), day.session.totalVolume ? `${Math.round(day.session.totalVolume).toLocaleString(intl)} kg` : '—', 'text-brand-teal'],
              [t('calendar.avgRpe'), day.session.avgRpe ? num(day.session.avgRpe) : '—', 'text-brand-yellow'],
              [t('calendar.duration'), day.session.duration ? duration(day.session.duration) : '—', 'text-dark-100'],
              [t('calendar.sessions'), String(day.session.sessionCount), 'text-dark-100'],
            ].map(([k, v, tone]) => (
              <View key={k} className="flex-row justify-between">
                <Text className="text-xs text-dark-400">{k}</Text>
                <Text className={`text-xs font-bold ${tone}`}>{v}</Text>
              </View>
            ))}
          </View>
        </View>
        {top.length > 0 && (
          <View className="mt-3 flex-row flex-wrap gap-x-3 gap-y-1">
            {top.slice(0, 3).map((f) => (
              <View key={f.muscleName} className="flex-row items-center gap-1">
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: fatigue[fatigueBand(f.fatigueLevelAfter)] }} />
                <Text className="text-[11px] text-dark-300">{f.muscleName}</Text>
              </View>
            ))}
            {top.length > 3 && <Text className="text-[11px] text-dark-400">{t('calendar.morePlus', { count: top.length - 3 })}</Text>}
          </View>
        )}
      </View>

      <Text className="text-xs uppercase tracking-wider text-dark-300">{t('calendar.exercises', { count: day.session.exerciseCount })}</Text>
      {day.sessions.map((session, sIdx) => {
        const label = t('calendar.session', { number: sIdx + 1 })
        return (
          <View key={session.id} className="gap-2">
            <View className="flex-row items-center justify-between px-1">
              <Text className="text-xs uppercase tracking-wider text-dark-400">
                {label} · {new Date(session.dateTime).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })}
              </Text>
              <Pressable
                onPress={() => deleteSession(session.id, label)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('calendar.deleteTitle', { label })}
              >
                <TrashIcon className="h-4 w-4 text-dark-400" />
              </Pressable>
            </View>
            {session.wod && <WodScore wod={session.wod} />}
            {session.exercises.length === 0 && !session.wod && (
              <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
                <Text className="text-sm text-dark-400">{t('calendar.noSets')}</Text>
              </View>
            )}
            {session.exercises.map((ex, idx) => (
              <ExerciseRow key={ex.workoutExerciseId} exercise={ex} onPress={() =>
                router.push({ pathname: '/calendar/exercise', params: { sessionId: session.id, index: String(idx) } })} />
            ))}
          </View>
        )
      })}
    </View>
  )
}

/** A WOD session's score, above its movements */
function WodScore({ wod }: { wod: NonNullable<DaySession['wod']> }) {
  const { t } = useT()
  return (
    <View className="flex-row items-center gap-3 rounded-card border border-brand-teal/40 bg-brand-teal/10 p-4">
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text numberOfLines={1} className="shrink text-[15px] font-bold text-dark-100">{wod.name}</Text>
          <FormatTag format={wod.format} />
        </View>
        <Text className="mt-0.5 text-xs text-dark-300">{wod.scaled ? t('wod.scaled') : t('wod.rx')}</Text>
      </View>
      {wod.feel && <FeelChip feel={wod.feel} />}
      <Text className="text-xl font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{scoreText(wod, t)}</Text>
    </View>
  )
}

/** One exercise of the day: name, sets (or distance and pace, or a WOD movement's total), the note */
function ExerciseRow({ exercise, onPress }: { exercise: DayExercise; onPress: () => void }) {
  const { t, tn, num, intl } = useT()
  // A WOD movement is one row carrying reps per round × rounds
  const wod = exercise.sets.find((s) => s.wod)?.wod
  const wodLine = wod
    ? [
        wod.reps && wod.rounds ? `${Math.round(wod.reps * wod.rounds)} ${t('wod.unit.reps')}` : null,
        wod.distance && wod.rounds ? `${Math.round(wod.distance * wod.rounds * 1000)} m` : null,
        wod.weight ? `${num(wod.weight)} kg` : null,
      ].filter(Boolean).join(' · ') || t('modality.wod')
    : null
  const cardio = exercise.sets.filter((s) => s.cardio)
  const isCardio = cardio.length > 0
  const km = cardio.reduce((sum, s) => sum + (s.cardio?.distance ?? 0), 0)
  const sec = cardio.reduce((sum, s) => sum + (s.cardio?.time ?? 0), 0)
  const volume = exercise.sets.reduce((sum, s) => sum + (s.strength ? s.strength.reps * s.strength.weight : 0), 0)

  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="rounded-card border border-dark-600 bg-dark-800 active:opacity-70">
      <View className="flex-row items-center gap-3 p-4">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-dark-700">
          <ModalityIcon modality={wod ? 'WOD' : isCardio ? 'Cardio' : 'Strength'} className="h-5 w-5 text-brand-teal" />
        </View>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-sm font-semibold text-dark-100">{exercise.name}</Text>
          <Text className="mt-0.5 text-xs text-dark-400">
            {wodLine ?? (isCardio
              ? `${num(km, 2)} km · ${fmtTime(sec)}${km > 0 && sec > 0 ? ` · ${fmtTime(sec / km)} /km` : ''}`
              : `${tn('calendar.sets', exercise.sets.length)}${volume > 0 ? ` · ${Math.round(volume).toLocaleString(intl)} kg` : ''}`)}
          </Text>
        </View>
        <ChevronRightIcon className="h-4 w-4 text-dark-400" />
      </View>
      {exercise.notes ? (
        <View className="-mt-1 flex-row items-start gap-2 px-4 pb-3.5">
          <NoteIcon className="mt-0.5 h-3.5 w-3.5 text-dark-400" />
          <Text numberOfLines={2} className="flex-1 text-xs leading-5 text-dark-300">{exercise.notes}</Text>
        </View>
      ) : null}
    </Pressable>
  )
}
