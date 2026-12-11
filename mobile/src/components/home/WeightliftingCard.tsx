import { router, useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { totalSets } from '../../lib/liftLog'
import { LiftBase, MAX_NAME } from '../../lib/weightlifting'
import { useLiftLogStore } from '../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../store/useWeightliftingStore'
import { ChevronRightIcon, ModalityIcon } from '../icons'

/** The two lifts a weightlifter is measured by */
const HEADLINE: LiftBase[] = ['SNATCH', 'CLEAN_AND_JERK']

/**
 * Home's card for an athlete whose focus is weightlifting: the snatch and
 * C&J maxes (an estimate is marked), a nudge to set up weightlifting if they
 * haven't, and the main action, logging a session. The whole weightlifting
 * home is one tap away. Data from useWeightliftingStore, the same copy the
 * Plan tab's weightlifting screens use.
 */
export function WeightliftingCard() {
  const { t, tn } = useT()
  const summary = useWeightliftingStore((s) => s.summary)
  const draft = useLiftLogStore((s) => s.lifts)

  useFocusEffect(
    useCallback(() => {
      void useWeightliftingStore.getState().load()
    }, []),
  )

  const maxes = HEADLINE.filter((b) => summary?.maxes[b])

  return (
    <View className="mt-4 rounded-card border border-dark-600 bg-dark-800 p-4">
      <Pressable onPress={() => router.push('/workout/lifts')} accessibilityRole="button" className="flex-row items-center gap-2.5 active:opacity-70">
        <ModalityIcon modality="Weightlifting" className="h-5 w-5 text-brand-teal" />
        <Text className="flex-1 text-[15px] font-bold text-dark-100">{t('modality.weightlifting')}</Text>
        <ChevronRightIcon className="h-4 w-4 text-dark-400" />
      </Pressable>

      {maxes.length > 0 && (
        <View className="mt-3 flex-row gap-2">
          {maxes.map((b) => {
            const m = summary!.maxes[b]!
            const est = m.source === 'estimate'
            return (
              <View key={b} className={`flex-1 rounded-btn px-3 py-2.5 ${est ? 'border border-dashed border-dark-500' : 'bg-dark-700'}`}>
                <Text numberOfLines={1} className="text-xs text-dark-300">{t(MAX_NAME[b])}</Text>
                <Text className="mt-0.5 text-[22px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                  {m.weight}<Text className="text-xs font-normal text-dark-300"> kg{est ? ` · ${t('home.est')}` : ''}</Text>
                </Text>
              </View>
            )
          })}
        </View>
      )}

      {summary && !summary.experience && (
        <Pressable onPress={() => router.push('/workout/wl-setup')} accessibilityRole="button"
          className="mt-3 rounded-btn border border-brand-teal/40 bg-brand-teal/10 px-3.5 py-3 active:opacity-80">
          <Text className="text-sm font-bold text-dark-100">{t('wl.setupTitle')}</Text>
          <Text className="mt-0.5 text-xs leading-relaxed text-dark-300">{t('hub.setupPrompt')}</Text>
        </Pressable>
      )}

      <Pressable onPress={() => router.push('/workout/wl-log')} accessibilityRole="button"
        className="mt-3 h-12 items-center justify-center rounded-btn bg-brand-teal active:opacity-80">
        <Text className="text-[15px] font-semibold text-black">{draft.length > 0 ? t('hub.continueLog') : t('home.log')}</Text>
      </Pressable>
      {draft.length > 0 && (
        <Text className="mt-1.5 text-center text-xs text-dark-300">{t('hub.draft', { lifts: draft.length, sets: tn('calendar.sets', totalSets(draft)) })}</Text>
      )}
    </View>
  )
}
