import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { StepButton } from '../../../components/workout/Stepper'
import { useT } from '../../../i18n'
import { complexBases, liftName, MAX_NAME, pctRef } from '../../../lib/weightlifting'
import { useLiftLogStore } from '../../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'

/**
 * Build a complex: 2–4 lifts done back to back as one set at one weight
 * (clean + front squat + jerk). Parts are picked with the same picker as
 * lifts (`wl-pick?for=complex`) into a small draft in useLiftLogStore
 * (`complex`); "Add complex" turns it into a log card.
 *
 * Its % reads from the weakest part's max (a C&J when there's both a clean
 * and a jerk), since the weakest part limits the weight; the card's chip can
 * switch it to another part's max.
 */
export default function BuildComplex() {
  const { t } = useT()
  const parts = useLiftLogStore((s) => s.complex)
  const summary = useWeightliftingStore((s) => s.summary)
  const store = useLiftLogStore.getState()
  const maxes = summary?.maxes ?? {}
  const { weakest } = complexBases(parts.map((p) => p.exercise), maxes)
  const total = parts.reduce((n, p) => n + p.reps, 0)

  const maxLine = (e: (typeof parts)[number]['exercise']) => {
    const ref = pctRef(e)
    if (ref.kind !== 'base') return t('pick.ownMax')
    const m = maxes[ref.base]
    return m ? t('cx.max', { lift: t(MAX_NAME[ref.base]), kg: m.weight }) : t('pick.noMax')
  }

  return (
    <View className="flex-1 bg-dark-900">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-32 pt-3">
        <View className="rounded-card bg-dark-800 p-4">
          <Text className="text-[13px] uppercase tracking-[0.6px] text-dark-300">{t('cx.preview')}</Text>
          {parts.length === 0 ? (
            <Text className="mt-1.5 text-base text-dark-300">{t('cx.empty')}</Text>
          ) : (
            <>
              <Text className="mt-1.5 text-xl font-semibold leading-7 text-dark-100">
                {parts.map((p, i) => (
                  <Text key={i}>
                    {i > 0 ? ' + ' : ''}
                    {liftName(p.exercise)} <Text className="text-brand-teal">{p.reps}</Text>
                  </Text>
                ))}
              </Text>
              <Text className="mt-1 text-[13px] text-dark-300">{t('cx.setIs', { n: total })}</Text>
            </>
          )}
        </View>

        <View className="mt-3 overflow-hidden rounded-card bg-dark-800">
          {parts.map((p, i) => (
            <View key={`${p.exercise.id}-${i}`} className={`flex-row items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-dark-600' : ''}`}>
              <View className="items-center">
                <Pressable onPress={() => store.complexMove(i, -1)} disabled={i === 0} hitSlop={6} accessibilityLabel={t('log.menuUp')}>
                  <Text className={`text-xs ${i === 0 ? 'text-dark-500' : 'text-dark-300'}`}>▲</Text>
                </Pressable>
                <Text className="text-[15px] font-semibold text-dark-300">{i + 1}</Text>
                <Pressable onPress={() => store.complexMove(i, 1)} disabled={i === parts.length - 1} hitSlop={6} accessibilityLabel={t('log.menuDown')}>
                  <Text className={`text-xs ${i === parts.length - 1 ? 'text-dark-500' : 'text-dark-300'}`}>▼</Text>
                </Pressable>
              </View>
              <View className="min-w-0 flex-1">
                <Text className="text-[17px] font-semibold text-dark-100">{liftName(p.exercise)}</Text>
                <Text className="text-[13px] text-dark-300">{maxLine(p.exercise)}</Text>
              </View>
              <StepButton label="−" onPress={() => (p.reps <= 1 ? store.complexRemove(i) : store.complexSetReps(i, p.reps - 1))} />
              <Text className="w-6 text-center text-[17px] font-bold text-dark-100">{p.reps}</Text>
              <StepButton label="+" onPress={() => store.complexSetReps(i, p.reps + 1)} />
            </View>
          ))}
          {parts.length < 4 && (
            <Pressable
              onPress={() => router.push({ pathname: '/workout/wl-pick', params: { for: 'complex' } })}
              className={`px-4 py-3.5 active:opacity-60 ${parts.length > 0 ? 'border-t border-dark-600' : ''}`}
            >
              <Text className="text-base font-semibold text-brand-teal">
                {t('cx.addPartBtn')} <Text className="font-normal text-dark-300">· {t('cx.partsOf', { n: parts.length })}</Text>
              </Text>
            </Pressable>
          )}
        </View>
        {parts.length > 0 && <Text className="mt-2 px-1 text-xs text-dark-300">{t('cx.removeHint')}</Text>}

        {weakest && parts.length >= 2 && (
          <View className="mt-4 flex-row gap-2.5 rounded-card border border-dark-600 p-3.5">
            <Text className="text-base text-dark-300">ⓘ</Text>
            <Text className="flex-1 text-[13px] leading-[18px] text-dark-300">
              {t('cx.pctNote', { lift: t(MAX_NAME[weakest]), kg: maxes[weakest]?.weight ?? '—' })}
            </Text>
          </View>
        )}
      </ScrollView>

      <View className="absolute bottom-0 left-0 right-0 border-t border-dark-600 bg-dark-900 px-4 pb-8 pt-3">
        <Pressable
          onPress={() => {
            if (store.complexCommit()) router.back()
          }}
          disabled={parts.length < 2}
          className={`h-[52px] items-center justify-center rounded-card ${parts.length < 2 ? 'bg-dark-600' : 'bg-brand-teal active:opacity-80'}`}
        >
          <Text className={`text-[17px] font-semibold ${parts.length < 2 ? 'text-dark-300' : 'text-black'}`}>{t('cx.add')}</Text>
        </Pressable>
      </View>
    </View>
  )
}
