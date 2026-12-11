import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useHistory } from '../../../hooks/useHistory'
import { localDay } from '../../../lib/liftLog'
import { MessageKey, useT } from '../../../i18n'
import { useThemeColors } from '../../../theme/useThemeColors'
import { HistoryRow } from '../../../types'

/** Workout history, newest first, cursor-paged with lean rows. */

const fmtDate = (iso: string, intl: string) => {
  const date = new Date(iso)
  const today = new Date()
  const sameYear = date.getFullYear() === today.getFullYear()
  return date.toLocaleDateString(intl, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

type T = ReturnType<typeof useT>

/**
 * A session's length. `duration` arrives from the API in SECONDS — see the
 * `HistoryRow.duration` doc comment in workout-history.service ("Seconds.
 * Never null"). This read it as minutes, so a 3m19s run printed as "3h 19m"
 * and a 36s session as "36m".
 */
const fmtDuration = (seconds: number, t: T['t']) => {
  const total = Math.max(0, Math.round(seconds))
  // Sub-minute sessions are real (a single sprint), and "0m" reads as an error
  if (total < 60) return t('unit.seconds', { n: total })
  const minutes = Math.round(total / 60)
  if (minutes < 60) return t('unit.minutes', { n: minutes })
  return t('unit.hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 })
}

/**
 * A session's one-line summary: distance, tonnage, or set count, by what it
 * contains.
 *
 * Numbers go through the locale: a bare toLocaleString() follows the browser's
 * locale, not the app's, so 5940 kg rendered as "5.940 kg" — which reads as
 * 5.94. `distanceKm` is an unrounded sum from the API, so it is fixed to two
 * decimals here as well as localised.
 */
const summarise = (session: HistoryRow, { tn, num, intl }: T): string => {
  const parts: string[] = [tn('calendar.sets', session.setCount)]
  if (session.distanceKm > 0) parts.unshift(`${num(session.distanceKm, 2)} km`)
  if (session.totalVolume > 0) parts.push(`${session.totalVolume.toLocaleString(intl)} kg`)
  // "RPE" is used untranslated in Greek gyms, like km and kg
  if (session.avgRpe != null) parts.push(`RPE ${session.avgRpe}`)
  return parts.join(' · ')
}

/**
 * The value is what the API filters on and must stay in English; only the label
 * is translated.
 */
const MODALITY_FILTERS: { value: string; label: MessageKey }[] = [
  { value: 'All', label: 'history.filterAll' },
  { value: 'Strength', label: 'modality.strength' },
  { value: 'Calisthenics', label: 'modality.calisthenics' },
  { value: 'Cardio', label: 'modality.cardio' },
  { value: 'Mobility', label: 'modality.mobility' },
  { value: 'WOD', label: 'modality.wod' },
  { value: 'Weightlifting', label: 'modality.weightlifting' },
]

export default function History() {
  const { t } = useT()
  const [filter, setFilter] = useState('All')

  return (
    <View className="flex-1 bg-dark-900">
      {/* Native header title (the back button comes with the stack) */}
      <Stack.Screen options={{ title: t('history.title') }} />

      {/* Filter chips: a horizontal ScrollView replaces overflow-x-auto */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2 px-4 py-3"
        >
          {MODALITY_FILTERS.map((m) => {
            const selected = filter === m.value
            return (
              <Pressable
                key={m.value}
                onPress={() => setFilter(m.value)}
                className={`rounded-full px-3 py-1.5 ${selected ? 'bg-brand-teal' : 'border border-dark-600 bg-dark-800'}`}
              >
                <Text className={`text-xs font-semibold ${selected ? 'text-black' : 'text-dark-300'}`}>
                  {t(m.label)}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>

      {/* key={filter}: a new filter remounts the list, which resets its state */}
      <HistoryList key={filter} filter={filter} />
    </View>
  )
}

/** The list for one filter. All loading state lives in useHistory. */
function HistoryList({ filter }: { filter: string }) {
  const translation = useT()
  const { t, tn } = translation
  const { teal } = useThemeColors()
  const { sessions, hasMore, isLoading, isLoadingMore, isRefreshing, error, loadMore, refresh } =
    useHistory(filter === 'All' ? undefined : filter)

  if (isLoading) {
    return (
      <View className="gap-2 px-4">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className="h-20 rounded-card bg-dark-800 opacity-60" />
        ))}
      </View>
    )
  }

  return (
    <FlatList
      data={sessions}
      keyExtractor={(s) => s.id}
      renderItem={({ item }) => <SessionRow session={item} translation={translation} />}
      contentContainerClassName="gap-2 px-4 pb-4"
      // iOS only pads the FIRST scroll view in a tab for the translucent tab
      // bar, and here that's the chip row, so the list asks for it explicitly
      contentInsetAdjustmentBehavior="automatic"
      // Infinite scroll instead of the web's "Load more" button
      onEndReached={hasMore ? loadMore : undefined}
      onEndReachedThreshold={0.5}
      // Pull down to refresh, the native gesture
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={teal} />}
      ListEmptyComponent={
        error === 'load' ? (
          <View className="rounded-card border border-brand-red/30 bg-dark-800 p-4">
            <Text className="text-sm text-dark-100">{t('history.loadError')}</Text>
          </View>
        ) : (
          <View className="rounded-card border border-dark-600 bg-dark-800 p-5">
            <Text className="text-sm font-semibold text-dark-100">
              {t(filter === 'All' ? 'history.emptyAll' : 'history.emptyFiltered')}
            </Text>
            <Text className="mt-2 text-xs leading-relaxed text-dark-300">
              {t(filter === 'All' ? 'history.emptyAllBody' : 'history.emptyFilteredBody')}
            </Text>
          </View>
        )
      }
      ListFooterComponent={
        sessions.length === 0 ? undefined : isLoadingMore ? (
          <ActivityIndicator className="mt-3" color={teal} />
        ) : error === 'loadMore' ? (
          <Pressable onPress={loadMore} className="mt-3 items-center active:opacity-70">
            <Text className="text-xs text-brand-red">{t('history.loadMoreError')}</Text>
          </Pressable>
        ) : !hasMore ? (
          // Easter-egg footer: h-12 + -mb-12 cancel out, so the list "ends" at
          // the last card and this sits below it, hidden behind the tab bar.
          // It only shows when you drag past the end (iOS bounce).
          <View className="-mb-12 h-12 justify-center">
            <Text className="text-center text-xs text-dark-400">
              {tn('history.allShown', sessions.length)}
            </Text>
          </View>
        ) : undefined
      }
    />
  )
}

/** One session card. Not tappable yet: on the web it opens the day in Calendar, which isn't ported. */
function SessionRow({ session, translation }: { session: HistoryRow; translation: T }) {
  const { t } = translation
  // Opens the day in the Calendar tab. The local day, not dateTime.slice(0, 10):
  // that is the UTC date, a day late for a workout after 22:00 in Greece.
  return (
    <Pressable
      onPress={() => router.navigate({ pathname: '/calendar', params: { date: localDay(new Date(session.dateTime)) } })}
      accessibilityRole="button"
      className="rounded-card border border-dark-600 bg-dark-800 p-3.5 active:opacity-70"
    >
      <View className="flex-row items-center gap-2">
        <Text className="text-sm font-bold text-dark-100">{fmtDate(session.dateTime, translation.intl)}</Text>
        {session.templateName && (
          <Text
            numberOfLines={1}
            className="max-w-[120px] rounded-badge bg-brand-teal/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand-teal"
          >
            {session.templateName}
          </Text>
        )}
      </View>
      <Text className="mt-1 text-xs text-dark-300" style={{ fontVariant: ['tabular-nums'] }}>
        {fmtDuration(session.duration, t)} · {summarise(session, translation)}
      </Text>
      <Text numberOfLines={2} className="mt-1.5 text-[11px] leading-relaxed text-dark-400">
        {session.exercises.map((e) => e.name).join(', ') || t('history.noExercises')}
      </Text>
    </Pressable>
  )
}
