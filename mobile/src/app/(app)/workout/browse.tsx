import { router, Stack } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { ContinueTray, TRAY_SPACE } from '../../../components/workout/ContinueTray'
import { SearchIcon, SparkleIcon } from '../../../components/icons'
import { MessageKey, useT } from '../../../i18n'
import { exerciseService } from '../../../services/exercise.service'
import { useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { ExerciseCategory, FatigueStatus } from '../../../types'

const STATUS_LABEL: Record<FatigueStatus, MessageKey> = {
  recovered: 'muscle.statusRecovered',
  moderate: 'muscle.statusModerate',
  high: 'muscle.statusHigh',
}

/**
 * Strength step 1: pick a muscle group. Each card shows how fatigued that
 * group is right now, so the athlete can steer toward what's recovered.
 */
export default function BrowseCategories() {
  const { t, tn } = useT()
  const colors = useThemeColors()
  const selected = useWorkoutStore((s) => s.selectedExercises)
  const [categories, setCategories] = useState<ExerciseCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(
    () =>
      exerciseService
        .getCategories()
        .then((list) => {
          setCategories(list)
          setError(false)
        })
        .catch(() => setError(true)),
    [],
  )

  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [load])

  const refresh = () => {
    setRefreshing(true)
    load().finally(() => setRefreshing(false))
  }

  const recovered = categories.find((c) => c.fatigueStatus === 'recovered')

  return (
    <View className="flex-1 bg-dark-900">
      {/* The search button lives in the native header */}
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => router.push({ pathname: '/workout/exercises', params: { focus: '1' } })}
              hitSlop={10}
              accessibilityLabel={t('browse.searchAll')}
            >
              <SearchIcon className="h-5 w-5 text-dark-100" />
            </Pressable>
          ),
        }}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="px-5 pt-2"
        contentContainerStyle={{ paddingBottom: selected.length > 0 ? TRAY_SPACE + 24 : 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.teal} />}
      >
        <Text className="mb-4 text-xs text-dark-300">{t('browse.subtitle')}</Text>

        {/* Suggestion strip, from the same fatigue numbers as Home */}
        {!loading && !error && (
          <View className="mb-6 flex-row items-center gap-2.5 rounded-btn border border-brand-teal/30 bg-brand-teal/10 px-3.5 py-3">
            <SparkleIcon className="h-[18px] w-[18px] text-brand-teal" />
            <Text className="flex-1 text-[13px] leading-snug text-dark-200">
              {recovered ? t('browse.suggest', { name: recovered.name }) : t('browse.allFatigued')}
            </Text>
          </View>
        )}

        <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('browse.muscleGroups')}</Text>

        {loading ? (
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <View key={i} className="h-[112px] w-[48.5%] rounded-card bg-dark-800 opacity-60" />
            ))}
          </View>
        ) : error ? (
          <Pressable onPress={refresh} className="rounded-card border border-brand-red/30 bg-dark-800 p-4">
            <Text className="text-sm text-dark-100">{t('browse.loadError')}</Text>
            <Text className="mt-1 text-xs text-brand-teal">{t('common.tryAgain')}</Text>
          </Pressable>
        ) : (
          // Two columns: wrap + a fixed width, instead of CSS grid
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {categories.map((c) => {
              const picked = selected.filter((se) => se.exercise.categories.includes(c.name)).length
              const dot = colors.fatigue[c.fatigueStatus]
              return (
                <Pressable
                  key={c.id}
                  onPress={() => router.push({ pathname: '/workout/exercises', params: { category: c.name } })}
                  className="w-[48.5%] rounded-card border border-dark-600 bg-dark-800 px-3.5 py-3.5 active:opacity-70"
                >
                  <View className="flex-row items-start justify-between">
                    <Text className="text-[15px] font-bold text-dark-100">{c.name}</Text>
                    {picked > 0 && (
                      <View className="h-5 w-5 items-center justify-center rounded-full bg-brand-teal">
                        <Text className="text-[10px] font-bold text-black">{picked}</Text>
                      </View>
                    )}
                  </View>
                  <View className="mb-1 mt-2 flex-row items-center gap-1.5">
                    <View className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: dot }} />
                    <Text className="text-xs font-semibold" style={{ color: dot }}>
                      {t(STATUS_LABEL[c.fatigueStatus])}
                    </Text>
                  </View>
                  <Text className="text-xs text-dark-300">{tn('browse.count', c.exerciseCount)}</Text>
                </Pressable>
              )
            })}
          </View>
        )}
      </ScrollView>

      <ContinueTray />
    </View>
  )
}
