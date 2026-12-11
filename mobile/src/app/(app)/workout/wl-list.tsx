import { router, Stack, useFocusEffect } from 'expo-router'
import { useCallback, useMemo } from 'react'
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { Caption } from '../../../components/lifting/bits'
import { useT } from '../../../i18n'
import type { MessageKey } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { FAMILIES, LiftFamily, liftName } from '../../../lib/weightlifting'
import { ListState } from '../../../services/weightlifting.service'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { Exercise } from '../../../types'

const FAMILY_TITLE: Record<LiftFamily, MessageKey> = {
  snatch: 'pick.fam.snatch',
  clean: 'pick.fam.clean',
  jerk: 'pick.fam.jerk',
  clean_and_jerk: 'pick.fam.cleanAndJerk',
  strength: 'pick.fam.strength',
}

/**
 * Your lift list. The catalogue's lifts come switched on; switch off the ones
 * you don't do and they leave the picker and the home (their history stays).
 * "Added by you" holds the other strength exercises you log as lifts: their %
 * reads from their own best.
 *
 * Wiring: every change goes through useWeightliftingStore.setListState, which
 * updates the screen at once and then saves (PUT /weightlifting/list/:id).
 * The picker and the home read the same `summary.list`, so they follow.
 */
export default function EditLifts() {
  const { t } = useT()
  const { teal, neutral } = useThemeColors()
  const lifts = useWeightliftingStore((s) => s.lifts)
  const summary = useWeightliftingStore((s) => s.summary)
  const list = summary?.list

  useFocusEffect(
    useCallback(() => {
      const s = useWeightliftingStore.getState()
      if (s.lifts.length === 0 || !s.summary) void s.load()
    }, []),
  )

  const hidden = useMemo(() => new Set(list?.hidden ?? []), [list])
  const added = useMemo(() => lifts.filter((l) => !l.liftMeta && list?.added.includes(l.id)), [lifts, list])
  const byFamily = useMemo(() => {
    const catalogue = lifts.filter((l) => l.liftMeta)
    return FAMILIES.map((f) => ({
      family: f,
      // The lift that defines a max first, its variants under it (as in the picker)
      rows: catalogue
        .filter((l) => l.liftMeta!.family === f)
        .sort((a, b) => Number(!!b.liftMeta!.max) - Number(!!a.liftMeta!.max) || a.liftMeta!.order - b.liftMeta!.order),
    }))
  }, [lifts])

  const change = (e: Exercise, state: ListState) => {
    useWeightliftingStore
      .getState()
      .setListState(e, state)
      .catch((err) => Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline'))))
  }

  const remove = (e: Exercise) =>
    Alert.alert(t('list.removeTitle', { name: liftName(e) }), t('list.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.remove'), style: 'destructive', onPress: () => change(e, 'default') },
    ])

  const showAll = () => {
    for (const id of hidden) {
      const e = lifts.find((l) => l.id === id)
      if (e) change(e, 'default')
    }
  }

  return (
    <ScrollView className="flex-1 bg-dark-900" contentContainerClassName="px-4 pb-12 pt-3">
      <Stack.Screen
        options={{
          title: t('list.title'),
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text className="text-[17px] font-semibold text-brand-teal">{t('common.done')}</Text>
            </Pressable>
          ),
        }}
      />
      <Text className="text-[15px] leading-5 text-dark-300">{t('list.intro')}</Text>

      <Caption className="mt-6">{t('list.mine')}</Caption>
      <View className="overflow-hidden rounded-card bg-dark-800">
        {added.map((e, i) => (
          <View key={e.id} className={`min-h-[56px] flex-row items-center gap-3 px-4 py-2.5 ${i > 0 ? 'border-t border-dark-600' : ''}`}>
            <View className="min-w-0 flex-1">
              <Text numberOfLines={1} className="text-[17px] text-dark-100">{e.name}</Text>
              <Text className="mt-0.5 text-[13px] text-dark-300">{t('pick.ownMax')}</Text>
            </View>
            <Pressable onPress={() => remove(e)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('list.removeTitle', { name: e.name })}>
              <Text className="text-[15px] text-dark-300">{t('common.remove')}</Text>
            </Pressable>
          </View>
        ))}
        {added.length === 0 && <Text className="px-4 pt-3 text-[13px] leading-5 text-dark-300">{t('list.mineEmpty')}</Text>}
        <Pressable
          onPress={() => router.push('/workout/wl-add')}
          className={`min-h-[52px] flex-row items-center gap-2 px-4 active:opacity-60 ${added.length > 0 ? 'border-t border-dark-600' : ''}`}
        >
          <View className="h-6 w-6 items-center justify-center rounded-full bg-brand-teal">
            <Text className="text-base font-bold leading-5 text-black">+</Text>
          </View>
          <Text className="text-[17px] text-brand-teal">{t('list.add')}</Text>
        </Pressable>
      </View>

      {byFamily.map(({ family, rows }) =>
        rows.length === 0 ? null : (
          <View key={family}>
            <Caption className="mt-6">{t(FAMILY_TITLE[family])}</Caption>
            <View className="overflow-hidden rounded-card bg-dark-800">
              {rows.map((e, i) => {
                const on = !hidden.has(e.id)
                const child = !e.liftMeta!.max
                return (
                  <View
                    key={e.id}
                    className={`min-h-[52px] flex-row items-center gap-3 py-2 pr-4 ${child ? 'pl-7' : 'pl-4'} ${i > 0 ? 'border-t border-dark-600' : ''}`}
                  >
                    <Text numberOfLines={1} className={`min-w-0 flex-1 ${child ? 'text-base' : 'text-[17px] font-semibold'} ${on ? 'text-dark-100' : 'text-dark-400'}`}>
                      {liftName(e)}
                    </Text>
                    <Switch
                      value={on}
                      onValueChange={(v) => change(e, v ? 'default' : 'hidden')}
                      trackColor={{ true: teal, false: neutral[600] }}
                      accessibilityLabel={t('list.shownA11y', { name: liftName(e) })}
                    />
                  </View>
                )
              })}
            </View>
          </View>
        ),
      )}

      {hidden.size > 0 && (
        <Pressable onPress={showAll} className="mt-6 items-center py-2 active:opacity-60">
          <Text className="text-[15px] text-brand-teal">{t('list.showAll', { n: hidden.size })}</Text>
        </Pressable>
      )}
    </ScrollView>
  )
}
