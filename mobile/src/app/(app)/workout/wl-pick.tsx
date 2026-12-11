import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { SearchIcon } from '../../../components/icons'
import { useT } from '../../../i18n'
import { ownMax } from '../../../lib/liftLog'
import { FAMILIES, inLiftList, LiftFamily, liftFamily, liftName, MAX_NAME, pctRef } from '../../../lib/weightlifting'
import type { MessageKey } from '../../../i18n'
import { useLiftLogStore } from '../../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

type Tab = 'recent' | LiftFamily

const FAMILY_TAB: Record<LiftFamily, MessageKey> = {
  snatch: 'pick.fam.snatch',
  clean: 'pick.fam.clean',
  jerk: 'pick.fam.jerk',
  clean_and_jerk: 'pick.fam.cleanAndJerk',
  strength: 'pick.fam.strength',
}

/**
 * Add a lift to the log, or a part to a complex (`?for=complex`): search,
 * or browse by family. Each row says which max its % reads from and your
 * best single. The lift that defines a max is on top, its variants under it.
 * Only your list shows: the catalogue's lifts minus the ones you hid, plus
 * the exercises you added (under Strength). "Edit" in the header changes it.
 */
export default function PickLift() {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const { for: mode } = useLocalSearchParams<{ for?: string }>()
  const forComplex = mode === 'complex'
  const lifts = useWeightliftingStore((s) => s.lifts)
  // Selectors return what's stored as-is: a new [] or .map() here would be a
  // "different" value on every check, and React would re-render forever
  const summary = useWeightliftingStore((s) => s.summary)
  const draft = useLiftLogStore((s) => s.lifts)
  const bests = useMemo(() => summary?.bests ?? [], [summary])
  // Your list: what the picker offers (see inLiftList)
  const all = useMemo(() => lifts.filter((l) => inLiftList(l, summary?.list)), [lifts, summary])
  const [search, setSearch] = useState('')

  useFocusEffect(
    useCallback(() => {
      if (useWeightliftingStore.getState().lifts.length === 0) void useWeightliftingStore.getState().load()
    }, []),
  )

  // Lifts with logged bests, most recently trained first
  const recent = useMemo(() => {
    const last = new Map<string, number>()
    for (const b of bests) last.set(b.exerciseId, Math.max(last.get(b.exerciseId) ?? 0, b.date ? Date.parse(b.date) : 0))
    return all.filter((l) => last.has(l.id)).sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0)).slice(0, 12)
  }, [all, bests])

  const [tab, setTab] = useState<Tab>(() => (recent.length > 0 ? 'recent' : 'snatch'))
  const inLog = new Set(draft.flatMap((l) => (l.exercise ? [l.exercise.id] : [])))

  const pick = (e: Exercise) => {
    if (forComplex) {
      useLiftLogStore.getState().complexAdd(e)
      router.back()
      return
    }
    useLiftLogStore.getState().addLift(e)
    router.back()
  }

  const query = search.trim().toLowerCase()
  // In a family: the lifts that define a max first, then their variants, then the exercises you added
  const order = (l: Exercise) => (l.liftMeta ? (l.liftMeta.max ? 0 : 1) : 2)
  const shown = query
    ? all.filter((l) => liftName(l).toLowerCase().includes(query))
    : tab === 'recent'
      ? recent
      : all
          .filter((l) => liftFamily(l) === tab)
          .sort((a, b) => order(a) - order(b) || (a.liftMeta?.order ?? 0) - (b.liftMeta?.order ?? 0) || liftName(a).localeCompare(liftName(b)))

  const sub = (l: Exercise) => {
    const ref = pctRef(l)
    if (ref.kind === 'base' && l.liftMeta?.max) {
      const m = summary?.maxes[ref.base]
      if (!m) return t('pick.noMax')
      const date = m.date ? new Date(m.date).toLocaleDateString(intl, { day: 'numeric', month: 'short' }) : null
      return m.source === 'estimate' ? t('pick.maxEst', { kg: m.weight }) : date ? t('pick.maxOn', { kg: m.weight, date }) : t('pick.max', { kg: m.weight })
    }
    return ref.kind === 'base' ? t('pick.pctOf', { lift: t(MAX_NAME[ref.base]) }) : t('pick.ownMax')
  }

  const tabs: Tab[] = [...(recent.length > 0 ? (['recent'] as const) : []), ...FAMILIES]

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          title: forComplex ? t('cx.addPart') : t('log.addLift'),
          headerRight: () => (
            <Pressable onPress={() => router.push('/workout/wl-list')} hitSlop={8} accessibilityRole="button">
              <Text className="text-[17px] text-brand-teal">{t('list.edit')}</Text>
            </Pressable>
          ),
        }}
      />
      <View className="px-4 pt-3">
        <View className="h-10 flex-row items-center gap-2 rounded-[10px] bg-dark-700 px-3">
          <SearchIcon className="h-4 w-4 text-dark-300" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('pick.search')}
            placeholderTextColor={colors.neutral[400]}
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel={t('pick.search')}
            className="flex-1 text-[17px] text-dark-100"
          />
        </View>
      </View>
      {!query && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="max-h-[52px] flex-grow-0" contentContainerClassName="gap-2 px-4 py-2.5">
          {tabs.map((f) => {
            const on = f === tab
            return (
              <Pressable
                key={f}
                onPress={() => setTab(f)}
                className={`h-8 justify-center rounded-full border px-3.5 ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-500'}`}
              >
                <Text className={`text-[15px] ${on ? 'font-semibold text-black' : 'text-dark-100'}`}>
                  {f === 'recent' ? t('pick.recent') : t(FAMILY_TAB[f])}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      )}

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerClassName="pb-28">
        <View className="mx-4 mt-1 overflow-hidden rounded-card bg-dark-800">
          {shown.map((l, i) => {
            const added = !forComplex && inLog.has(l.id)
            // A variant sits under the lift that defines its max; your own exercises don't
            const child = !query && tab !== 'recent' && !!l.liftMeta && !l.liftMeta.max
            const best = ownMax(bests, l.id)
            return (
              <Pressable
                key={l.id}
                onPress={() => pick(l)}
                disabled={added}
                className={`min-h-[60px] flex-row items-center gap-3 py-2.5 pr-4 active:opacity-60 ${child ? 'pl-7' : 'pl-4'} ${i > 0 ? 'border-t border-dark-600' : ''}`}
              >
                <View className="min-w-0 flex-1">
                  <Text className={`${child ? 'text-base' : 'text-[17px] font-semibold'} text-dark-100`}>{liftName(l)}</Text>
                  <Text className="mt-0.5 text-[13px] text-dark-300">{sub(l)}</Text>
                </View>
                {best && (
                  <View className="items-end">
                    <Text className="text-[11px] text-dark-300">{t('pick.best')}</Text>
                    <Text className="text-[15px] font-semibold text-dark-100">
                      {best.weight} <Text className="text-xs font-normal text-dark-300">kg</Text>
                    </Text>
                  </View>
                )}
                <View className={`h-7 w-7 items-center justify-center rounded-full ${added ? 'bg-brand-teal/15' : 'bg-brand-teal'}`}>
                  <Text className={`text-lg font-bold leading-6 ${added ? 'text-brand-teal' : 'text-black'}`}>{added ? '✓' : '+'}</Text>
                </View>
              </Pressable>
            )
          })}
          {shown.length === 0 && <Text className="p-4 text-sm text-dark-300">{t('pick.none')}</Text>}
          {/* The way to change the list, at the bottom of every tab too */}
          {!query && tab !== 'recent' && (
            <Pressable onPress={() => router.push('/workout/wl-list')} className="border-t border-dark-600 px-4 py-3.5 active:opacity-60">
              <Text className="text-[15px] text-brand-teal">{tab === 'strength' ? t('list.addOrHide') : t('list.hideSome')}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      {!forComplex && (
        <View className="absolute bottom-0 left-0 right-0 items-center border-t border-dark-600 bg-dark-900 pb-8 pt-3">
          <Pressable
            onPress={() => {
              useLiftLogStore.getState().complexReset()
              router.replace('/workout/wl-complex')
            }}
            hitSlop={8}
          >
            <Text className="text-[17px] font-semibold text-brand-teal">{t('pick.buildComplex')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}
