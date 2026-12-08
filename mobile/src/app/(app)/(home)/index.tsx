import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, RefreshControl, Text, useWindowDimensions, View } from 'react-native'
import { ChevronRightIcon, HistoryListIcon, TrendingUpIcon } from '../../../components/icons'
import { MuscleFatiguePopup } from '../../../components/muscle/MuscleFatiguePopup'
import { BodySide, MuscleMap } from '../../../components/muscle/MuscleMap'
import { Screen } from '../../../components/Screen'
import { useT } from '../../../i18n'
import { withAlpha } from '../../../lib/fatigueColors'
import { useAuthStore } from '../../../store/useAuthStore'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { ThemeColors, useThemeColors } from '../../../theme/useThemeColors'

/**
 * Readiness uses the fatigue palette, reversed: high readiness = recovered
 * colour. (Its thresholds, 70 / 40, are the web's.)
 */
const readinessColor = (score: number, fatigue: ThemeColors['fatigue']) =>
  score >= 70 ? fatigue.recovered : score >= 40 ? fatigue.moderate : fatigue.high

/** Band → label; the dot colours come from the theme */
const LEGEND = [
  { band: 'recovered', label: 'home.legendRecovered' },
  { band: 'moderate', label: 'home.legendModerate' },
  { band: 'high', label: 'home.legendFatigue' },
] as const

/**
 * Home: greeting, readiness score, the muscle fatigue map, and what sleep did
 * to readiness.
 *
 * Not ported yet (their screens don't exist on mobile): the
 * "Finish your setup" card, and the tilt effect on the body (needs a motion
 * sensor package).
 */
export default function Home() {
  const { t } = useT()
  const user = useAuthStore((s) => s.user)
  // One selector per value: Home re-renders only when one of these changes
  const readinessScore = useFatigueStore((s) => s.readinessScore)
  const sleep = useFatigueStore((s) => s.sleep)
  const loaded = useFatigueStore((s) => s.loaded)
  const isLoading = useFatigueStore((s) => s.isLoading)
  const error = useFatigueStore((s) => s.error)
  const fetchFatigue = useFatigueStore((s) => s.fetchFatigue)
  const [side, setSide] = useState<BodySide>('front')
  const { fatigue, teal } = useThemeColors()

  // Body size follows the screen, since there's no CSS flex-1/max-h to lean on:
  // 52% of the screen height, kept between 300 and 500 px
  const { height: screenHeight } = useWindowDimensions()
  const mapHeight = Math.round(Math.min(500, Math.max(300, screenHeight * 0.50)))
  const gender = user?.profile?.gender

  useEffect(() => {
    void fetchFatigue()
  }, [fetchFatigue])

  const readiness = readinessColor(readinessScore, fatigue)

  return (
    <Screen
      scroll
      refreshControl={
        // Spinner only for a pull, not for the first load (that has its own skeleton)
        <RefreshControl refreshing={loaded && isLoading} onRefresh={fetchFatigue} tintColor={teal} />
      }
    >
      {/* Header */}
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-sm text-dark-300">{t('home.hello')}</Text>
          <Text numberOfLines={1} className="text-2xl font-bold text-dark-100">
            {user?.profile?.name ?? t('common.athlete')}
          </Text>
        </View>

        {/* Readiness badge */}
        <View
          className="items-center rounded-2xl border border-dark-600 bg-dark-800 px-3 py-2"
          // Tinted with the readiness colour once loaded (style overrides the classes)
          style={loaded ? { borderColor: withAlpha(readiness, 0.4), backgroundColor: withAlpha(readiness, 0.2) } : undefined}
        >
          <Text className="text-[10px] uppercase tracking-wide text-dark-300">{t('home.readiness')}</Text>
          {loaded ? (
            <Text className="text-lg font-bold" style={{ color: readiness }}>{readinessScore}%</Text>
          ) : (
            <View className="mt-1 h-5 w-8 rounded bg-dark-600" />
          )}
        </View>
      </View>

      {/* Progress and History, side by side as on the web */}
      <View className="mt-4 flex-row gap-2">
        <Link href="/progress" asChild>
          <Pressable className="flex-1 flex-row items-center gap-2 rounded-btn border border-dark-600 bg-dark-800 px-3 py-2.5 active:opacity-80">
            <TrendingUpIcon className="h-4 w-4 text-brand-teal" />
            <Text className="flex-1 text-xs font-semibold text-dark-100">{t('home.progress')}</Text>
            <ChevronRightIcon className="h-3.5 w-3.5 text-dark-400" />
          </Pressable>
        </Link>
        <Link href="/history" asChild>
          <Pressable className="flex-1 flex-row items-center gap-2 rounded-btn border border-dark-600 bg-dark-800 px-3 py-2.5 active:opacity-80">
            <HistoryListIcon className="h-4 w-4 text-brand-teal" />
            <Text className="flex-1 text-xs font-semibold text-dark-100">{t('home.history')}</Text>
            <ChevronRightIcon className="h-3.5 w-3.5 text-dark-400" />
          </Pressable>
        </Link>
      </View>

      {/* Front / back toggle */}
      <View className="mt-5 flex-row self-center rounded-full border border-dark-600 bg-dark-800 p-0.5">
        {(['front', 'back'] as const).map((s) => (
          <Pressable
            key={s}
            onPress={() => setSide(s)}
            className={`rounded-full px-4 py-1.5 ${side === s ? 'bg-brand-teal' : ''}`}
          >
            <Text className={`text-xs font-semibold ${side === s ? 'text-black' : 'text-dark-300'}`}>
              {t(s === 'front' ? 'home.front' : 'home.back')}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Body map. Both drawings fill their own box head to feet, so they need
          no offset (the web lifts the female one 12%, which here pushed her
          head into the toggle) */}
      {/* No fixed height: the map sizes itself (the female one is a bit
          taller), and the legend below moves with it */}
      <View className="mt-4 items-center">
        {/* Always the body: until fatigue arrives it is drawn in the no-data
            grey and gently pulses, then the colours fill in */}
        <MuscleMap side={side} gender={gender} height={mapHeight} loading={!loaded && !error} />
      </View>

      {/* Legend */}
      <View className="mt-8 flex-row gap-4 self-center rounded-full border border-dark-600 bg-dark-800 px-4 py-2">
        {LEGEND.map(({ band, label }) => (
          <View key={band} className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: fatigue[band] }} />
            <Text className="text-[10px] text-dark-300">{t(label)}</Text>
          </View>
        ))}
      </View>

      {error && (
        <Text className="mt-4 text-center text-xs text-brand-red">{t('home.loadError')}</Text>
      )}

      {/* What sleep did to readiness. The note comes translated from the server
          (Accept-Language). Sleep logging isn't on mobile yet, so no "Log it" link. */}
      {sleep && (
        <View className="mt-6 rounded-card border border-dark-600 bg-dark-800 px-3 py-2.5">
          <Text className={`text-xs leading-relaxed ${sleep.applied ? 'text-dark-300' : 'text-dark-400'}`}>
            {sleep.note}
          </Text>
        </View>
      )}

      {/* Opens itself when a muscle is selected */}
      <MuscleFatiguePopup />
    </Screen>
  )
}
