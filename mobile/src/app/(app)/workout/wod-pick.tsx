import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native'
import { PlusIcon, SearchIcon } from '../../../components/icons'
import { MessageKey, useT } from '../../../i18n'
import { exerciseService } from '../../../services/exercise.service'
import { useWodStore } from '../../../store/useWodStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

/**
 * Add a movement to the WOD (a modal over the builder). Any exercise can be
 * a WOD movement, so the search covers the whole catalogue; with nothing
 * typed it lists the box staples (the WOD type). Whatever isn't in the
 * catalogue can still go in as text: it's part of the WOD, it just can't
 * count toward muscle fatigue.
 *
 * The search waits until typing pauses (250 ms) so it doesn't ask the
 * server on every letter; `cancelled` drops an older answer that arrives
 * after a newer search started.
 */
export default function WodPick() {
  const { t } = useT()
  const colors = useThemeColors()
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<Exercise[] | null>(null)
  const [failed, setFailed] = useState(false)
  const query = search.trim()

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      exerciseService
        .getExercises(query ? { search: query } : { modality: 'WOD' })
        .then((list) => {
          if (cancelled) return
          setResults(list)
          setFailed(false)
        })
        .catch(() => !cancelled && setFailed(true))
    }, query ? 250 : 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  const add = (exercise: Exercise | null) => {
    useWodStore.getState().addMovement(exercise ? { exerciseId: exercise.id, name: exercise.name } : { exerciseId: null, name: query })
    router.back()
  }

  return (
    <View className="flex-1 bg-dark-900">
      <View className="mx-4 mb-2 mt-3 flex-row items-center gap-2 rounded-btn bg-dark-800 px-3">
        <SearchIcon className="h-4 w-4 text-dark-400" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          autoFocus
          placeholder={t('wod.searchPlaceholder')}
          placeholderTextColor={colors.neutral[400]}
          returnKeyType="search"
          autoCorrect={false}
          className="flex-1 py-3 text-[16px] text-dark-100"
        />
      </View>

      {query.length > 0 && (
        <Pressable onPress={() => add(null)} className="mx-4 mb-1 flex-row items-center gap-3 rounded-card border border-dashed border-dark-500 px-3.5 py-3 active:opacity-70">
          <PlusIcon className="h-4 w-4 text-brand-teal" />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-dark-100">{t('wod.addAsText', { name: query })}</Text>
            <Text className="text-xs text-dark-400">{t('wod.addAsTextSub')}</Text>
          </View>
        </Pressable>
      )}

      {failed && <Text className="mt-6 text-center text-sm text-dark-300">{t('common.offline')}</Text>}
      {!results && !failed && <ActivityIndicator className="mt-8" color={colors.teal} />}
      {results && (
        <FlatList
          data={results}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerClassName="px-4 pb-10"
          ListHeaderComponent={!query ? <Text className="mb-1 mt-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('wod.staples')}</Text> : undefined}
          ListEmptyComponent={<Text className="mt-6 text-center text-sm text-dark-300">{t('wod.noMatch')}</Text>}
          renderItem={({ item }) => (
            <Pressable onPress={() => add(item)} className="flex-row items-center border-b border-dark-700 py-3.5 active:opacity-60">
              <Text className="flex-1 text-[15px] text-dark-100">{item.name}</Text>
              <Text className="text-xs text-dark-400">{t(`modality.${item.modality.toLowerCase()}` as MessageKey)}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  )
}
