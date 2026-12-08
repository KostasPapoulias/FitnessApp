import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { AlertTriangleIcon, ModalityIcon, SearchIcon, StarFilledIcon } from '../../../components/icons'
import { ContinueTray, TRAY_SPACE } from '../../../components/workout/ContinueTray'
import { useT } from '../../../i18n'
import { commonValues } from '../../../lib/workout'
import { exerciseService } from '../../../services/exercise.service'
import { useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

const ALL = '__all__'

/**
 * Strength step 2: pick exercises. Reached two ways (both through URL params,
 * the expo-router way to pass small values between screens):
 *   /workout/exercises?category=Chest   one muscle group
 *   /workout/exercises?focus=1          every strength exercise, search focused
 *
 * Search and filters run on the phone over the loaded list, like the web.
 * The muscle and equipment chips are built from the list itself, so a chip
 * never leads to an empty result. (The web hardcoded the muscle chips per group.)
 */
export default function ExerciseList() {
  const { t, tn } = useT()
  const colors = useThemeColors()
  const { category, focus } = useLocalSearchParams<{ category?: string; focus?: string }>()

  const selected = useWorkoutStore((s) => s.selectedExercises)
  const addExercise = useWorkoutStore((s) => s.addExercise)
  const removeExercise = useWorkoutStore((s) => s.removeExercise)

  const [exercises, setExercises] = useState<Exercise[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [muscle, setMuscle] = useState(ALL)
  const [equipment, setEquipment] = useState(ALL)
  const [favouritesOnly, setFavouritesOnly] = useState(false)

  useEffect(() => {
    let active = true
    exerciseService
      .getExercises({ modality: 'Strength', category })
      .then((list) => active && setExercises(list))
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [category])

  // Chip values, recomputed only when the list changes
  const muscleOptions = useMemo(
    () => commonValues(exercises.map((ex) => ex.muscles.filter((m) => m.role === 'primary').map((m) => m.name))),
    [exercises],
  )
  const equipmentOptions = useMemo(() => commonValues(exercises.map((ex) => ex.equipment)), [exercises])

  const query = search.trim().toLowerCase()
  const filtered = exercises.filter(
    (ex) =>
      ex.name.toLowerCase().includes(query) &&
      (muscle === ALL || ex.muscles.some((m) => m.name === muscle)) &&
      (equipment === ALL || ex.equipment.includes(equipment)) &&
      (!favouritesOnly || ex.isFavorite === true),
  )

  const isSelected = (id: string) => selected.some((se) => se.exercise.id === id)
  const toggle = (ex: Exercise) => (isSelected(ex.id) ? removeExercise(ex.id) : addExercise(ex))

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen options={{ title: category ?? t('exlist.title') }} />

      {/* Search, with the favourites star inside it */}
      <View className="mx-5 mb-3 mt-2 flex-row items-center gap-3 rounded-btn border border-dark-600 bg-dark-800 px-4">
        <SearchIcon className="h-4 w-4 text-dark-400" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('exlist.search')}
          placeholderTextColor={colors.neutral[400]}
          autoFocus={focus === '1'}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          className="flex-1 py-3 text-sm text-dark-100"
        />
        <Pressable
          onPress={() => setFavouritesOnly((v) => !v)}
          hitSlop={8}
          accessibilityLabel={t('exlist.favouritesOnly')}
          accessibilityState={{ selected: favouritesOnly }}
        >
          <StarFilledIcon className={`h-[18px] w-[18px] ${favouritesOnly ? 'text-brand-yellow' : 'text-dark-500'}`} />
        </Pressable>
      </View>

      <ChipRow options={muscleOptions} value={muscle} onChange={setMuscle} allLabel={t('exlist.all')} tone="teal" />
      <ChipRow options={equipmentOptions} value={equipment} onChange={setEquipment} allLabel={t('exlist.all')} tone="neutral" />

      <FlatList
        data={loading ? [] : filtered}
        keyExtractor={(ex) => ex.id}
        renderItem={({ item }) => <ExerciseRow exercise={item} selected={isSelected(item.id)} onToggle={toggle} />}
        contentContainerClassName="gap-3 px-5 pt-1"
        contentContainerStyle={{ paddingBottom: selected.length > 0 ? TRAY_SPACE + 16 : 16 }}
        // The translucent tab bar: see History for why the list asks explicitly
        contentInsetAdjustmentBehavior="automatic"
        // Scrolling hides the keyboard; a tap on a row works even while it's up
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          loading ? undefined : (
            <Text className="text-xs uppercase tracking-wider text-dark-300">{tn('browse.count', filtered.length)}</Text>
          )
        }
        ListEmptyComponent={
          loading ? (
            <View className="gap-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} className="h-[72px] rounded-card bg-dark-800 opacity-60" />
              ))}
            </View>
          ) : (
            <EmptyState
              error={error}
              favouritesOnly={favouritesOnly}
              search={search}
              onShowAll={() => setFavouritesOnly(false)}
            />
          )
        }
      />

      <ContinueTray />
    </View>
  )
}

/** A horizontal row of filter chips with "All" first. Hidden with fewer than 2 options. */
function ChipRow({
  options, value, onChange, allLabel, tone,
}: {
  options: string[]
  value: string
  onChange: (v: string) => void
  allLabel: string
  tone: 'teal' | 'neutral'
}) {
  if (options.length < 2) return null
  const on = tone === 'teal' ? 'bg-brand-teal border-brand-teal' : 'bg-dark-100 border-dark-100'
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-5 pb-3">
        {[ALL, ...options].map((opt) => {
          const selected = value === opt
          return (
            <Pressable
              key={opt}
              onPress={() => onChange(opt)}
              className={`rounded-full border px-3 py-1.5 ${selected ? on : 'border-dark-600 bg-dark-800'}`}
            >
              <Text className={`text-xs font-medium ${selected ? (tone === 'teal' ? 'text-black' : 'text-dark-900') : 'text-dark-300'}`}>
                {opt === ALL ? allLabel : opt}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

/** One exercise. The whole row toggles it (there's no detail screen on mobile yet). */
function ExerciseRow({
  exercise, selected, onToggle,
}: {
  exercise: Exercise
  selected: boolean
  onToggle: (ex: Exercise) => void
}) {
  const { t } = useT()
  const subtitle =
    (exercise.muscles.map((m) => m.name).join(' · ') || exercise.modality) +
    (exercise.equipment.length > 0 ? ` · ${exercise.equipment[0]}` : '')

  return (
    <Pressable
      onPress={() => onToggle(exercise)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={t(selected ? 'exlist.remove' : 'exlist.add', { name: exercise.name })}
      className={`flex-row items-center gap-3 rounded-card border p-3 active:opacity-70 ${
        selected
          ? 'border-brand-teal bg-brand-teal/10'
          : exercise.fatigueWarning
            ? 'border-brand-red/40 bg-brand-red/5'
            : 'border-dark-600 bg-dark-800'
      }`}
    >
      <View className={`h-11 w-11 items-center justify-center rounded-xl ${selected ? 'bg-brand-teal/20' : 'bg-dark-700'}`}>
        <ModalityIcon modality={exercise.modality} className="h-5 w-5 text-dark-300" />
      </View>

      <View className="min-w-0 flex-1">
        <Text className="text-sm font-semibold text-dark-100">{exercise.name}</Text>
        <Text numberOfLines={1} className="mt-0.5 text-xs text-dark-400">{subtitle}</Text>
        {exercise.fatigueWarning && (
          <View className="mt-0.5 flex-row items-center gap-1">
            <AlertTriangleIcon className="h-3.5 w-3.5 text-brand-red" />
            <Text className="text-xs text-brand-red">{t('exlist.fatigueWarning')}</Text>
          </View>
        )}
        {exercise.injuryCaution && (
          <View className="mt-0.5 flex-row items-center gap-1">
            <AlertTriangleIcon className="h-3.5 w-3.5 text-brand-yellow" />
            <Text className="text-xs text-brand-yellow">{t('exlist.injuryCaution')}</Text>
          </View>
        )}
        {exercise.needsMissingEquipment && (
          <Text className="mt-0.5 text-xs text-dark-400">{t('exlist.missingEquipment')}</Text>
        )}
      </View>

      <View className={`h-8 w-8 items-center justify-center rounded-lg ${selected ? 'bg-brand-teal' : 'bg-dark-700'}`}>
        <Text className={`text-base font-bold ${selected ? 'text-black' : 'text-dark-400'}`}>{selected ? '✓' : '+'}</Text>
      </View>
    </Pressable>
  )
}

function EmptyState({
  error, favouritesOnly, search, onShowAll,
}: {
  error: boolean
  favouritesOnly: boolean
  search: string
  onShowAll: () => void
}) {
  const { t } = useT()
  if (error) {
    return (
      <View className="rounded-card border border-brand-red/30 bg-dark-800 p-4">
        <Text className="text-sm text-dark-100">{t('exlist.loadError')}</Text>
      </View>
    )
  }
  return (
    <View className="items-center rounded-card border border-dark-600 bg-dark-800 p-5">
      <Text className="text-sm font-semibold text-dark-100">
        {favouritesOnly ? t('exlist.noFavourites') : search ? t('exlist.noMatch', { q: search }) : t('exlist.empty')}
      </Text>
      {favouritesOnly && (
        <Pressable onPress={onShowAll} className="mt-4 rounded-btn bg-dark-700 px-4 py-2.5 active:opacity-70">
          <Text className="text-sm font-bold text-dark-100">{t('exlist.showAll')}</Text>
        </Pressable>
      )}
    </View>
  )
}
