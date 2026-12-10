import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { MessageKey, useT } from '../../../i18n'
import { autoWarmup, WarmupItem } from '../../../lib/warmup'
import { cardExercises } from '../../../lib/liftLog'
import { useLiftLogStore } from '../../../store/useLiftLogStore'

const GROUP_LABEL: Record<WarmupItem['group'], MessageKey> = {
  general: 'wu.group.general',
  snatch: 'wu.group.snatch',
  clean: 'wu.group.clean',
  jerk: 'wu.group.jerk',
  strength: 'wu.group.strength',
  custom: 'wu.group.custom',
}

/**
 * A warm-up to glance at, built from the lifts in today's log (or a general
 * one): general and mobility, then the drills for those lifts. Nothing to
 * tick and nothing logged; it's a reminder, behind a button you can hide.
 */
export default function WarmupReference() {
  const { t } = useT()
  const lifts = useLiftLogStore((s) => s.lifts)
  const items = autoWarmup(lifts.flatMap(cardExercises))

  return (
    <ScrollView className="flex-1 bg-dark-900" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-5 pb-10 pt-3">
      <Text className="mb-2 text-xs leading-relaxed text-dark-400">{t('wu.refHint')}</Text>
      {items.map((i, n) => (
        <View key={i.id}>
          {(n === 0 || items[n - 1].group !== i.group) && (
            <Text className="mb-1.5 mt-4 text-[10.5px] font-bold tracking-wider text-dark-400">{t(GROUP_LABEL[i.group])}</Text>
          )}
          <View className="flex-row justify-between border-b border-dark-700 py-2.5">
            <Text className="flex-1 pr-3 text-sm text-dark-100">{i.label ? t(i.label) : i.text}</Text>
            <Text className="text-xs text-dark-400">{i.amount ? t(i.amount.key, i.amount.params) : i.amountText}</Text>
          </View>
        </View>
      ))}
      <Pressable
        onPress={() => {
          useLiftLogStore.getState().setWarmupFab(false)
          router.back()
        }}
        className="mt-8 items-center py-3"
      >
        <Text className="text-sm font-semibold text-dark-400">{t('log.hideWarmupButton')}</Text>
      </Pressable>
    </ScrollView>
  )
}
