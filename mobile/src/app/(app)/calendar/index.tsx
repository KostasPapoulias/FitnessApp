import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, Text, View } from 'react-native'
import { ActivityTab } from '../../../components/calendar/ActivityTab'
import { MonthTab } from '../../../components/calendar/MonthTab'
import { MusclesTab } from '../../../components/calendar/MusclesTab'
import { Screen } from '../../../components/Screen'
import { useT } from '../../../i18n'
import { useCalendarStore } from '../../../store/useCalendarStore'
import { useThemeColors } from '../../../theme/useThemeColors'

type Tab = 'month' | 'activity' | 'muscles'
const TABS = [
  { id: 'month', label: 'calendar.tabMonth' },
  { id: 'activity', label: 'calendar.tabActivity' },
  { id: 'muscles', label: 'calendar.tabMuscles' },
] as const

/**
 * Calendar, ported from frontend/src/pages/Calendar.tsx. The three tabs are
 * components in components/calendar/; their data lives in useCalendarStore,
 * which this screen refreshes each time the tab comes into view (a workout
 * may have been logged meanwhile).
 *
 * `/calendar?date=YYYY-MM-DD` opens on that day (as the web's ?date= does).
 *
 * Changed from the web: weeks start on Monday in the month grid; a session is
 * deleted from a trash icon on its row and sets are edited from the exercise
 * sheet (no swipe rows or edit mode); tapping a day in the heatmap opens it
 * in Month. Not ported: a run's route map (MapLibre needs a dev build).
 */
export default function Calendar() {
  const { t, tn } = useT()
  const { teal } = useThemeColors()
  const [tab, setTab] = useState<Tab>('month')
  const [refreshing, setRefreshing] = useState(false)
  const streak = useCalendarStore((s) => s.activity?.streak.current)
  const error = useCalendarStore((s) => s.error)
  const { date } = useLocalSearchParams<{ date?: string }>()

  useFocusEffect(
    useCallback(() => {
      void useCalendarStore.getState().refresh()
    }, []),
  )

  // A deep link to a day. The tab switch happens while rendering (React's
  // pattern for state that follows a prop, instead of setState in an effect);
  // the effect loads the day and clears the param, so coming back to the tab
  // doesn't jump there again.
  const linked = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null
  const [handled, setHandled] = useState<string | null>(null)
  if (linked && linked !== handled) {
    setHandled(linked)
    setTab('month')
  }
  useEffect(() => {
    if (!linked) return
    void useCalendarStore.getState().selectDate(linked)
    router.setParams({ date: undefined })
  }, [linked])

  // Muscles is only fetched when first opened
  useEffect(() => {
    if (tab === 'muscles' && !useCalendarStore.getState().muscles) void useCalendarStore.getState().loadMuscles()
  }, [tab])

  const onRefresh = async () => {
    setRefreshing(true)
    const store = useCalendarStore.getState()
    await Promise.all([store.refresh(), tab === 'muscles' ? store.loadMuscles() : null])
    setRefreshing(false)
  }

  const pickDay = (day: string) => {
    setTab('month')
    void useCalendarStore.getState().selectDate(day)
  }

  return (
    <Screen scroll refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={teal} />}>
      <View className="mb-4 flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-dark-100">{t('calendar.title')}</Text>
        <View className="flex-row items-center gap-2">
          <View className="h-2 w-2 rounded-full bg-brand-teal" />
          <Text className="text-xs font-bold text-brand-teal">{streak == null ? '…' : tn('calendar.streak', streak)}</Text>
        </View>
      </View>

      <View className="mb-4 flex-row gap-2" accessibilityRole="tablist">
        {TABS.map((tb) => {
          const active = tab === tb.id
          return (
            <Pressable
              key={tb.id}
              onPress={() => setTab(tb.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className={`flex-1 items-center rounded-full border py-2 active:opacity-70 ${
                active ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-800'}`}
            >
              <Text className={`text-xs font-semibold ${active ? 'text-dark-900' : 'text-dark-300'}`}>{t(tb.label)}</Text>
            </Pressable>
          )
        })}
      </View>

      {error && <Text className="mb-3 text-center text-xs text-brand-red">{t('calendar.loadError')}</Text>}

      {tab === 'month' && <MonthTab />}
      {tab === 'activity' && <ActivityTab onPickDay={pickDay} />}
      {tab === 'muscles' && <MusclesTab />}
    </Screen>
  )
}
