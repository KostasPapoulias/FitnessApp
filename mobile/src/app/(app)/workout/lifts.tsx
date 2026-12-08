import { router, Stack, useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { ChevronRightIcon, HistoryListIcon, SearchIcon } from '../../../components/icons'
import { ContinueTray, TRAY_SPACE } from '../../../components/workout/ContinueTray'
import { useT } from '../../../i18n'
import {
  BASE_LABEL, defaultLiftSets, FAMILIES, FAMILY_LABEL, LiftFamily, liftChoiceFor, liftName, Max,
} from '../../../lib/weightlifting'
import { Best } from '../../../services/weightlifting.service'
import { maxForBase, useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

type Filter = LiftFamily | 'all'

/**
 * Weightlifting step 1: what to train today. Lifts are grouped the way coaches
 * group them (snatch, clean, jerk, clean & jerk, squats and strength), each
 * variation its own lift: power, hang, block, pause, muscle, tall, balances,
 * pulls, deadlifts. Every row says which max its % refers to, and your own
 * best on that exact lift.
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
  const [filter, setFilter] = useState<Filter>('all')

  // Refetched each time the screen shows: coming back from Records, maxes may have changed
  useFocusEffect(
    useCallback(() => {
      void useWeightliftingStore.getState().load()
    }, []),
  )

  const experience = summary?.experience ?? 'intermediate'
  const query = search.trim().toLowerCase()

  // Search covers every family; the chips narrow it to one
  const groups = useMemo(() => {
    const shown = lifts.filter(
      (e) => e.liftMeta && liftName(e).toLowerCase().includes(query) && (filter === 'all' || e.liftMeta.family === filter),
    )
    return FAMILIES.map((family) => ({
      family,
      items: shown.filter((e) => e.liftMeta!.family === family).sort((a, b) => a.liftMeta!.order - b.liftMeta!.order),
    })).filter((g) => g.items.length > 0)
  }, [lifts, query, filter])

  /** This exact lift's best single, any way it was received */
  const bestOf = (exerciseId: string): number | null => {
    const singles = (summary?.bests ?? []).filter((b: Best) => b.exerciseId === exerciseId && b.reps === 1)
    return singles.length ? Math.max(...singles.map((b) => b.weight)) : null
  }

  const toggle = (exercise: Exercise) => {
    const store = useWorkoutStore.getState()
    if (selected.some((se) => se.exercise.id === exercise.id)) {
      store.removeExercise(exercise.id)
      return
    }
    const max = maxForBase(summary, exercise.liftBase)
    store.addLift(exercise, liftChoiceFor(exercise, max), defaultLiftSets(exercise.liftMeta, experience, max?.weight))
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
        contentContainerClassName="pt-2"
        contentContainerStyle={{ paddingBottom: selected.length > 0 ? TRAY_SPACE + 24 : 24 }}
      >
        <Text className="mb-4 px-5 text-xs text-dark-300">{t('wl.pickSubtitle')}</Text>

        {/* No setup yet: percentages need maxes, so this comes first */}
        {summary && !summary.experience && (
          <Pressable
            onPress={() => router.push('/workout/wl-setup')}
            className="mx-5 mb-5 rounded-card border border-brand-teal/40 bg-brand-teal/10 px-4 py-3.5 active:opacity-80"
          >
            <Text className="text-sm font-bold text-dark-100">{t('wl.setupTitle')}</Text>
            <Text className="mt-1 text-xs leading-relaxed text-dark-300">{t('wl.setupPrompt')}</Text>
            <Text className="mt-2 text-xs font-bold text-brand-teal">{t('wl.setupEdit')}</Text>
          </Pressable>
        )}

        <View className="mx-5 mb-3 flex-row items-center gap-3 rounded-btn border border-dark-600 bg-dark-800 px-4">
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

        {/* Families */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-5 pb-4">
          {(['all', ...FAMILIES] as Filter[]).map((f) => {
            const on = filter === f
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                className={`rounded-full border px-3 py-1.5 ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-800'}`}
              >
                <Text className={`text-xs font-semibold ${on ? 'text-black' : 'text-dark-300'}`}>
                  {f === 'all' ? t('wl.familyAll') : t(FAMILY_LABEL[f])}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>

        {loading && lifts.length === 0 ? (
          <View className="gap-3 px-5">
            {[0, 1, 2, 3].map((i) => (
              <View key={i} className="h-[68px] rounded-card bg-dark-800 opacity-60" />
            ))}
          </View>
        ) : error && lifts.length === 0 ? (
          <Pressable
            onPress={() => useWeightliftingStore.getState().load()}
            className="mx-5 rounded-card border border-brand-red/30 bg-dark-800 p-4"
          >
            <Text className="text-sm text-dark-100">{t('wl.loadError')}</Text>
            <Text className="mt-1 text-xs text-brand-teal">{t('common.tryAgain')}</Text>
          </Pressable>
        ) : (
          groups.map((g) => (
            <View key={g.family} className="mb-5 px-5">
              <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t(FAMILY_LABEL[g.family])}</Text>
              <View className="gap-2">
                {g.items.map((e) => (
                  <LiftRow
                    key={e.id}
                    exercise={e}
                    max={maxForBase(summary, e.liftBase)}
                    best={bestOf(e.id)}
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
  exercise, max, best, selected, onToggle,
}: {
  exercise: Exercise
  max: Max | null
  best: number | null
  selected: boolean
  onToggle: () => void
}) {
  const { t } = useT()
  const name = liftName(exercise)
  const lift = t(BASE_LABEL[exercise.liftBase!])
  // A lift that defines its max shows that max; the rest say what their % refers to
  const reference = exercise.liftMeta?.max
    ? !max ? t('wl.noMax') : max.source === 'estimate' ? t('wl.maxEstimate', { kg: max.weight }) : t('wl.max', { kg: max.weight })
    : !max ? t('wl.pctOfLiftNone', { lift }) : max.source === 'estimate'
      ? t('wl.pctOfLiftEstimate', { lift, kg: max.weight })
      : t('wl.pctOfLift', { lift, kg: max.weight })

  return (
    <View
      className={`flex-row items-center gap-3 rounded-card border px-3 py-2.5 ${
        selected ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-800'
      }`}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={t(selected ? 'exlist.remove' : 'exlist.add', { name })}
        className="flex-1 flex-row items-center gap-3 active:opacity-70"
      >
        <View className="min-w-0 flex-1">
          <Text className="text-[14.5px] font-semibold text-dark-100">{name}</Text>
          <Text className={`mt-0.5 text-xs ${max?.source === 'estimate' ? 'italic text-dark-400' : 'text-dark-300'}`}>
            {reference}
          </Text>
          {/* Your own best on this exact lift, when it isn't already the max shown */}
          {best != null && !(exercise.liftMeta?.max && max?.weight === best) && (
            <Text className="mt-0.5 text-xs font-semibold text-brand-teal">{t('wl.yourBest', { kg: best })}</Text>
          )}
        </View>
        <View className={`h-8 w-8 items-center justify-center rounded-lg ${selected ? 'bg-brand-teal' : 'bg-dark-700'}`}>
          <Text className={`text-base font-bold ${selected ? 'text-black' : 'text-dark-400'}`}>{selected ? '✓' : '+'}</Text>
        </View>
      </Pressable>

      {/* The lift's history: bests, PRs and every session */}
      <Pressable
        onPress={() => router.push({ pathname: '/workout/lift-history', params: { exerciseId: exercise.id, name } })}
        hitSlop={8}
        accessibilityLabel={t('wl.historyOf', { name })}
        className="flex-row items-center pl-1 active:opacity-60"
      >
        <HistoryListIcon className="h-5 w-5 text-dark-400" />
        <ChevronRightIcon className="h-4 w-4 text-dark-500" />
      </Pressable>
    </View>
  )
}
