import { router, Stack } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native'
import { SearchIcon } from '../../../components/icons'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { inLiftList, liftName } from '../../../lib/weightlifting'
import { exerciseService } from '../../../services/exercise.service'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

/**
 * Add a strength exercise to your lift list: a row, a split squat, one you
 * made yourself. It's then logged like a lift, with its % read from its own
 * best. A catalogue lift you hid shows here too, and a tap brings it back.
 *
 * The strength catalogue (plus your own exercises) is fetched once and
 * searched on the phone: it's ~150 rows, so there's no need to ask the
 * server on every keystroke.
 */
export default function AddLift() {
  const { t } = useT()
  const colors = useThemeColors()
  const list = useWeightliftingStore((s) => s.summary?.list)
  const [all, setAll] = useState<Exercise[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let live = true
    exerciseService
      .getExercises({ modality: 'Strength' })
      .then((rows) => live && setAll(rows))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [])

  const query = search.trim().toLowerCase()
  const shown = useMemo(
    () => (all ?? []).filter((e) => !query || e.name.toLowerCase().includes(query) || liftName(e).toLowerCase().includes(query)),
    [all, query],
  )

  const add = (e: Exercise, isIn: boolean) => {
    if (isIn) return
    // A catalogue lift was hidden: back to default. Anything else: added
    useWeightliftingStore
      .getState()
      .setListState(e, e.liftMeta ? 'default' : 'added')
      .catch((err) => Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline'))))
  }

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          title: t('list.addTitle'),
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text className="text-[17px] font-semibold text-brand-teal">{t('common.done')}</Text>
            </Pressable>
          ),
        }}
      />
      <View className="px-4 pb-2 pt-3">
        <View className="h-10 flex-row items-center gap-2 rounded-[10px] bg-dark-700 px-3">
          <SearchIcon className="h-4 w-4 text-dark-300" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('list.search')}
            placeholderTextColor={colors.neutral[400]}
            autoCorrect={false}
            autoFocus
            clearButtonMode="while-editing"
            accessibilityLabel={t('list.search')}
            className="flex-1 text-[17px] text-dark-100"
          />
        </View>
        <Text className="mt-2 text-[13px] leading-5 text-dark-300">{t('list.addHint')}</Text>
      </View>

      {all == null && !failed ? (
        <ActivityIndicator className="mt-8" color={colors.teal} />
      ) : failed ? (
        <Text className="px-4 pt-6 text-[15px] text-dark-300">{t('list.loadError')}</Text>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerClassName="pb-12"
          ListEmptyComponent={<Text className="px-4 pt-4 text-[15px] text-dark-300">{t('list.none')}</Text>}
          renderItem={({ item: e }) => {
            const isIn = inLiftList(e, list)
            const sub = e.liftMeta
              ? isIn ? t('list.inCatalogue') : t('list.hiddenTap')
              : [e.isCustom ? t('list.yours') : null, e.categories.slice(0, 2).join(' · ')].filter(Boolean).join(' · ')
            return (
              <Pressable
                onPress={() => add(e, isIn)}
                disabled={isIn}
                accessibilityRole="button"
                accessibilityState={{ selected: isIn }}
                className="min-h-[56px] flex-row items-center gap-3 border-b border-dark-700 px-4 py-2.5 active:opacity-60"
              >
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="text-[17px] text-dark-100">{liftName(e)}</Text>
                  {sub ? <Text numberOfLines={1} className="mt-0.5 text-[13px] text-dark-300">{sub}</Text> : null}
                </View>
                <View className={`h-7 w-7 items-center justify-center rounded-full ${isIn ? 'bg-brand-teal/15' : 'bg-brand-teal'}`}>
                  <Text className={`text-lg font-bold leading-6 ${isIn ? 'text-brand-teal' : 'text-black'}`}>{isIn ? '✓' : '+'}</Text>
                </View>
              </Pressable>
            )
          }}
        />
      )}
    </View>
  )
}
