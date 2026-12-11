import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { ChevronLeftIcon, ChevronRightIcon } from '../../../components/icons'
import { Segmented } from '../../../components/lifting/bits'
import { LiftChart } from '../../../components/lifting/charts'
import { SessionCallout, WeekPanel } from '../../../components/lifting/LiftProgress'
import { useLiftHistory } from '../../../components/lifting/useLiftHistory'
import { useT } from '../../../i18n'
import { inRange, Range, RANGES } from '../../../lib/liftStats'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * A lift's chart, big: opened from the lift screen (hold the chart or tap ⤢),
 * full screen so nothing else competes with it. It starts on the same range,
 * kg / % and session, passed as route params; the history itself comes from
 * the store's cache (useLiftHistory), so it opens instantly.
 *
 * Bigger means more to read: each top set is labelled, the tooltip stays up,
 * the x axis has weeks, and ‹ › step one session at a time for precise
 * picking. Drag across the chart to scrub; the page doesn't scroll meanwhile.
 * Swipe-to-dismiss is off for this screen (workout/_layout.tsx), so a scrub
 * can't close it; Done does.
 */
export default function LiftChartScreen() {
  const { t } = useT()
  const colors = useThemeColors()
  const { height: screenH } = useWindowDimensions()
  const params = useLocalSearchParams<{ exerciseId: string; name?: string; range?: Range; mode?: 'kg' | 'pct'; selected?: string }>()
  const { data, error, reload, currentMax, exercise } = useLiftHistory(params.exerciseId)
  const [range, setRange] = useState<Range>(params.range && RANGES.includes(params.range) ? params.range : '12W')
  const [mode, setMode] = useState<'kg' | 'pct'>(params.mode === 'pct' ? 'pct' : 'kg')
  const [selected, setSelected] = useState<string | null>(params.selected || null)
  const [scrubbing, setScrubbing] = useState(false)
  const [now] = useState(() => new Date())

  const sessions = useMemo(() => inRange(data?.sessions ?? [], range, now), [data, range, now])
  const index = Math.max(0, sessions.findIndex((s) => s.sessionId === selected))
  const shown = sessions.length ? sessions[selected && sessions.some((s) => s.sessionId === selected) ? index : sessions.length - 1] : null
  const at = shown ? sessions.indexOf(shown) : -1
  const step = (by: number) => {
    const next = sessions[at + by]
    if (next) setSelected(next.sessionId)
  }

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          title: params.name ?? '',
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Text className="text-[17px] font-semibold text-brand-teal">{t('common.done')}</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView scrollEnabled={!scrubbing} contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-3 pb-12 pt-2">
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

        {!data && !error && <ActivityIndicator className="mt-10" color={colors.teal} />}
        {error && !data && (
          <Pressable onPress={reload} className="mt-4 rounded-card border border-brand-red/30 bg-dark-800 p-4">
            <Text className="text-sm text-dark-100">{t('wl.loadError')}</Text>
            <Text className="mt-1 text-xs text-brand-teal">{t('common.tryAgain')}</Text>
          </Pressable>
        )}

        {data && (
          <>
            <View className="mt-3 rounded-card bg-dark-800 px-1 pt-1">
              {sessions.length > 0 ? (
                <LiftChart
                  sessions={sessions}
                  currentMax={currentMax}
                  mode={mode}
                  selected={shown?.sessionId ?? null}
                  onSelect={setSelected}
                  height={Math.max(320, Math.round(screenH * 0.5))}
                  detailed
                  onScrubChange={setScrubbing}
                />
              ) : (
                <Text className="p-6 text-center text-sm text-dark-300">{t('detail.noneInRange')}</Text>
              )}
            </View>
            <Text className="mt-1.5 px-1 text-[11px] text-dark-300">{mode === 'pct' ? t('chart.pctCaption') : t('chart.hintBig')}</Text>

            {/* One session at a time */}
            {sessions.length > 1 && (
              <View className="mt-3 flex-row items-center justify-between">
                <Pressable
                  onPress={() => step(-1)}
                  disabled={at <= 0}
                  accessibilityLabel={t('chart.prev')}
                  className={`h-10 w-14 items-center justify-center rounded-btn bg-dark-800 active:opacity-60 ${at <= 0 ? 'opacity-40' : ''}`}
                >
                  <ChevronLeftIcon className="h-5 w-5 text-dark-100" />
                </Pressable>
                <Text className="text-[13px] text-dark-300">{t('chart.nOfM', { n: at + 1, m: sessions.length })}</Text>
                <Pressable
                  onPress={() => step(1)}
                  disabled={at >= sessions.length - 1}
                  accessibilityLabel={t('chart.next')}
                  className={`h-10 w-14 items-center justify-center rounded-btn bg-dark-800 active:opacity-60 ${at >= sessions.length - 1 ? 'opacity-40' : ''}`}
                >
                  <ChevronRightIcon className="h-5 w-5 text-dark-100" />
                </Pressable>
              </View>
            )}

            {shown && <SessionCallout session={shown} current={currentMax} mode={mode} planned={exercise?.liftMeta?.receive ?? null} />}
            <WeekPanel sessions={sessions} current={currentMax} mode={mode} height={180} onScrubChange={setScrubbing} />
          </>
        )}
      </ScrollView>
    </View>
  )
}
