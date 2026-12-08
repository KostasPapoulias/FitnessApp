import { router, Stack, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { ChevronRightIcon, HistoryListIcon, ModalityIcon, SearchIcon } from '../../../components/icons'
import { ContinueTray, TRAY_SPACE } from '../../../components/workout/ContinueTray'
import { useT } from '../../../i18n'
import { defaultLiftSets, defaultVariant, LiftBase, Max } from '../../../lib/weightlifting'
import { useWeightliftingStore, maxForBase } from '../../../store/useWeightliftingStore'
import { useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

/** Display order: competition lifts first, then the strength work that feeds them */
const ORDER = [
  'Snatch', 'Clean & Jerk', 'Clean', 'Jerk',
  'Clean Pull', 'Snatch Balance', 'Barbell Overhead Squat', 'Barbell Front Squat', 'Barbell Full Squat',
]
const rank = (e: Exercise) => {
  const i = ORDER.indexOf(e.name)
  return i < 0 ? ORDER.length : i
}
/** "The lifts": the competition lifts and their parts; everything else is strength for them */
const isMainLift = (e: Exercise) => e.liftStyle != null || e.liftBase === 'CLEAN_AND_JERK'

/**
 * Weightlifting step 1: what to train today. Instead of muscle groups, the
 * lifts themselves, each with your max, so you can see at a glance what a
 * percentage will mean. Variations (hang, power, split…) are chosen per lift
 * on the plan screen, not here.
 */
export default function LiftPicker() {
  const { t } = useT()
  const colors = useThemeColors()
  const summary = useWeightliftingStore((s) => s.summary)
  const lifts = useWeightliftingStore((s) => s.lifts)
  const loading = useWeightliftingStore((s) => s.loading)
  const error = useWeightliftingStore((s) => s.error)
  const selected = useWorkoutStore((s) => s.selectedExercises)
  const [search, setSearch] = useState('')

  // Refetched each time the screen shows: coming back from Records, maxes may have changed
  useFocusEffect(
    useCallback(() => {
      void useWeightliftingStore.getState().load()
    }, []),
  )

  const experience = summary?.experience ?? 'intermediate'
  const query = search.trim().toLowerCase()
  const shown = lifts.filter((e) => e.name.toLowerCase().includes(query)).sort((a, b) => rank(a) - rank(b))
  const groups = [
    { title: t('wl.groupLifts'), items: shown.filter(isMainLift) },
    { title: t('wl.groupStrength'), items: shown.filter((e) => !isMainLift(e)) },
  ].filter((g) => g.items.length > 0)

  const toggle = (exercise: Exercise) => {
    const store = useWorkoutStore.getState()
    if (selected.some((se) => se.exercise.id === exercise.id)) {
      store.removeExercise(exercise.id)
      return
    }
    const max = maxForBase(summary, exercise.liftBase)
    store.addLift(
      exercise,
      {
        ...defaultVariant(exercise.liftStyle),
        max: max ? { weight: max.weight, estimated: max.source === 'estimate' } : null,
      },
      defaultLiftSets(exercise.liftBase as LiftBase, exercise.liftStyle, experience, max?.weight),
    )
  }

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/workout/wl-setup')} hitSlop={10}>
              <Text className="text-[15px] font-semibold text-brand-teal">{t('wl.setupHeader')}</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-5 pt-2"
        contentContainerStyle={{ paddingBottom: selected.length > 0 ? TRAY_SPACE + 24 : 24 }}
      >
        <Text className="mb-4 text-xs text-dark-300">{t('wl.pickSubtitle')}</Text>

        {/* No setup yet: percentages need maxes, so this comes first */}
        {summary && !summary.experience && (
          <Pressable
            onPress={() => router.push('/workout/wl-setup')}
            className="mb-5 rounded-card border border-brand-teal/40 bg-brand-teal/10 px-4 py-3.5 active:opacity-80"
          >
            <Text className="text-sm font-bold text-dark-100">{t('wl.setupTitle')}</Text>
            <Text className="mt-1 text-xs leading-relaxed text-dark-300">{t('wl.setupPrompt')}</Text>
            <Text className="mt-2 text-xs font-bold text-brand-teal">{t('wl.setupEdit')}</Text>
          </Pressable>
        )}

        <View className="mb-5 flex-row items-center gap-3 rounded-btn border border-dark-600 bg-dark-800 px-4">
          <SearchIcon className="h-4 w-4 text-dark-400" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('wl.search')}
            placeholderTextColor={colors.neutral[400]}
            autoCorrect={false}
            clearButtonMode="while-editing"
            className="flex-1 py-3 text-sm text-dark-100"
          />
        </View>

        {loading && lifts.length === 0 ? (
          <View className="gap-3">
            {[0, 1, 2, 3].map((i) => (
              <View key={i} className="h-[68px] rounded-card bg-dark-800 opacity-60" />
            ))}
          </View>
        ) : error && lifts.length === 0 ? (
          <Pressable
            onPress={() => useWeightliftingStore.getState().load()}
            className="rounded-card border border-brand-red/30 bg-dark-800 p-4"
          >
            <Text className="text-sm text-dark-100">{t('wl.loadError')}</Text>
            <Text className="mt-1 text-xs text-brand-teal">{t('common.tryAgain')}</Text>
          </Pressable>
        ) : (
          groups.map((g) => (
            <View key={g.title} className="mb-5">
              <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{g.title}</Text>
              <View className="gap-2.5">
                {g.items.map((e) => (
                  <LiftRow
                    key={e.id}
                    exercise={e}
                    max={maxForBase(summary, e.liftBase)}
                    selected={selected.some((se) => se.exercise.id === e.id)}
                    onToggle={() => toggle(e)}
                  />
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <ContinueTray />
    </View>
  )
}

function LiftRow({
  exercise, max, selected, onToggle,
}: {
  exercise: Exercise
  max: Max | null
  selected: boolean
  onToggle: () => void
}) {
  const { t } = useT()
  const maxLine = !max
    ? t('wl.noMax')
    : max.source === 'estimate'
      ? t('wl.maxEstimate', { kg: max.weight })
      : t('wl.max', { kg: max.weight })

  return (
    <View
      className={`flex-row items-center gap-3 rounded-card border p-3 ${
        selected ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-800'
      }`}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={t(selected ? 'exlist.remove' : 'exlist.add', { name: exercise.name })}
        className="flex-1 flex-row items-center gap-3 active:opacity-70"
      >
        <View className={`h-11 w-11 items-center justify-center rounded-xl ${selected ? 'bg-brand-teal/20' : 'bg-dark-700'}`}>
          <ModalityIcon modality="Weightlifting" className="h-5 w-5 text-dark-300" />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-sm font-semibold text-dark-100">{exercise.name}</Text>
          <Text className={`mt-0.5 text-xs ${max?.source === 'estimate' ? 'italic text-dark-400' : 'text-dark-300'}`}>
            {maxLine}
          </Text>
        </View>
        <View className={`h-8 w-8 items-center justify-center rounded-lg ${selected ? 'bg-brand-teal' : 'bg-dark-700'}`}>
          <Text className={`text-base font-bold ${selected ? 'text-black' : 'text-dark-400'}`}>{selected ? '✓' : '+'}</Text>
        </View>
      </Pressable>

      {/* The lift's history: bests, PRs and every session */}
      <Pressable
        onPress={() =>
          router.push({ pathname: '/workout/lift-history', params: { exerciseId: exercise.id, name: exercise.name } })
        }
        hitSlop={8}
        accessibilityLabel={t('wl.historyOf', { name: exercise.name })}
        className="flex-row items-center pl-1 active:opacity-60"
      >
        <HistoryListIcon className="h-5 w-5 text-dark-400" />
        <ChevronRightIcon className="h-4 w-4 text-dark-500" />
      </Pressable>
    </View>
  )
}
