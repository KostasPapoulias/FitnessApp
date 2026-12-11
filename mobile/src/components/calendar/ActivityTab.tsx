import { useMemo } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { useCalendarStore } from '../../store/useCalendarStore'
import { useThemeColors } from '../../theme/useThemeColors'
import { FlameIcon } from '../icons'

/** Training that day, 0 (rest) to 4: the teal gets stronger */
export const heatClass = (level: number) =>
  ['bg-dark-700', 'bg-brand-teal/25', 'bg-brand-teal/50', 'bg-brand-teal/75', 'bg-brand-teal'][Math.min(Math.max(level, 0), 4)]

const CELL = 13
const GAP = 3

/**
 * Activity: a year of training as a heatmap (one column per week, Sunday on
 * top, as the server builds it), the streaks under it, and a nudge to keep
 * the chain going. The map opens scrolled to today; tapping a trained day
 * shows it in the Month tab.
 */
export function ActivityTab({ onPickDay }: { onPickDay: (date: string) => void }) {
  const { t } = useT()
  const { teal } = useThemeColors()
  const activity = useCalendarStore((s) => s.activity)
  const { intl } = useT()
  // The server's weeks start on Sunday (7 Jan 2024 was one)
  const weekdays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(intl, { weekday: 'narrow' }).format(new Date(2024, 0, 7 + i))),
    [intl],
  )

  if (!activity) return <ActivityIndicator className="mt-10" color={teal} />
  const { weeks, streak } = activity
  const gap = streak.longest - streak.current

  return (
    <View>
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-[15px] font-bold text-dark-100">{t('calendar.streakTitle')}</Text>
        <Text className="text-xs text-dark-300">{t('calendar.last12Months')}</Text>
      </View>

      <View className="rounded-card border border-dark-600 bg-dark-800 px-2 py-3.5">
        <View className="flex-row gap-1.5">
          <View style={{ gap: GAP, paddingTop: 14 }}>
            {weekdays.map((d, i) => (
              <Text key={i} style={{ height: CELL, lineHeight: CELL }} className="text-[9px] text-dark-400">{i % 2 ? d : ''}</Text>
            ))}
          </View>
          {/* Horizontal: the year is ~53 weeks wide. Scrolled to the end (today) on first layout */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            ref={(r) => { r?.scrollToEnd({ animated: false }) }}
          >
            <View>
              <View className="flex-row" style={{ gap: GAP, height: 14 }}>
                {weeks.map((w, wi) => (
                  // The label overflows its column, like the web's
                  <View key={wi} style={{ width: CELL, overflow: 'visible' }}>
                    <Text numberOfLines={1} style={{ width: 40 }} className="text-[9px] text-dark-400">{w.monthLabel}</Text>
                  </View>
                ))}
              </View>
              <View className="flex-row pr-6" style={{ gap: GAP }}>
                {weeks.map((w, wi) => (
                  <View key={wi} style={{ gap: GAP }}>
                    {w.days.map((d) =>
                      d.future ? (
                        <View key={d.date} style={{ width: CELL, height: CELL }} />
                      ) : (
                        <Pressable
                          key={d.date}
                          onPress={d.level ? () => onPickDay(d.date) : undefined}
                          accessibilityLabel={`${d.date} · ${d.level ? t('calendar.dayTrained') : t('calendar.dayRest')}`}
                          style={{ width: CELL, height: CELL }}
                          className={`rounded-[3px] ${heatClass(d.level)} ${d.level === 0 ? 'border border-dark-600' : ''}`}
                        />
                      ),
                    )}
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>
        <View className="mt-3 flex-row items-center justify-end gap-1 pr-1">
          <Text className="text-[10px] text-dark-400">{t('calendar.heatLess')}</Text>
          {[0, 1, 2, 3, 4].map((l) => <View key={l} className={`h-3 w-3 rounded-[3px] ${heatClass(l)}`} />)}
          <Text className="text-[10px] text-dark-400">{t('calendar.heatMore')}</Text>
        </View>
      </View>

      <View className="mt-4 flex-row flex-wrap" style={{ gap: 10 }}>
        {[
          { label: t('calendar.currentStreak'), value: t('calendar.days', { count: streak.current }), tone: 'text-brand-teal', sub: t('calendar.currentStreakSub') },
          { label: t('calendar.longestStreak'), value: t('calendar.days', { count: streak.longest }), tone: 'text-brand-orange', sub: t('calendar.longestStreakSub') },
          { label: t('calendar.thisYear'), value: String(streak.totalThisYear), tone: 'text-dark-100', sub: t('calendar.thisYearSub') },
          { label: t('calendar.consistency'), value: `${streak.consistencyPct}%`, tone: 'text-brand-green', sub: t('calendar.consistencySub') },
        ].map((c) => (
          <View key={c.label} style={{ width: '48.5%' }} className="rounded-card border border-dark-600 bg-dark-800 p-3.5">
            <Text className="mb-2 text-xs text-dark-300">{c.label}</Text>
            <Text className={`text-2xl font-extrabold ${c.tone}`}>{c.value}</Text>
            <Text className="mt-1 text-[11px] text-dark-400">{c.sub}</Text>
          </View>
        ))}
      </View>

      <View className="mt-4 flex-row gap-2.5 rounded-card border border-brand-teal/30 bg-brand-teal/10 p-3.5">
        <FlameIcon className="h-5 w-5 text-brand-teal" />
        <View className="flex-1">
          <Text className="mb-0.5 text-sm font-bold text-brand-teal">{t('calendar.keepChain')}</Text>
          <Text className="text-xs leading-relaxed text-dark-200">
            {gap > 0
              ? t('calendar.chainRecord', { days: streak.current, next: streak.current + 1, gap })
              : t('calendar.chainBest', { days: streak.current, next: streak.current + 1 })}
          </Text>
        </View>
      </View>
    </View>
  )
}
