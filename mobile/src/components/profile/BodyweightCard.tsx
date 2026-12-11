import { useMemo } from 'react'
import { Text, View } from 'react-native'
import { MessageKey, useT } from '../../i18n'
import { kgToLb } from '../../services/onboarding.service'
import { BiometricPoint } from '../../services/profile.service'
import { TrendChart } from '../progress/TrendChart'

/** WHO bands; the label always names the band, not just the colour */
const bmiBand = (bmi: number): { label: MessageKey; tone: string } =>
  bmi < 18.5 ? { label: 'bodyweight.underweight', tone: 'text-brand-yellow' }
    : bmi < 25 ? { label: 'bodyweight.normal', tone: 'text-brand-green' }
      : bmi < 30 ? { label: 'bodyweight.overweight', tone: 'text-brand-yellow' }
        : { label: 'bodyweight.obese', tone: 'text-brand-orange' }

/**
 * Bodyweight over time with BMI, ported from
 * frontend/src/components/profile/BodyweightCard.tsx. Stored in kg; shown in
 * the athlete's unit. BMI is worked out here, never stored.
 */
export function BodyweightCard({ points, heightCm, imperial }: {
  points: BiometricPoint[]
  /** Centimetres; BMI is hidden without it */
  heightCm?: number | null
  imperial: boolean
}) {
  const { t, num } = useT()
  const unit = imperial ? 'lb' : 'kg'
  const shown = (kg: number) => (imperial ? kgToLb(kg) : kg)
  const latest = points.length > 0 ? points[points.length - 1] : null

  const bmi = latest && heightCm && heightCm > 0 ? latest.value / (heightCm / 100) ** 2 : null
  const trend = useMemo(() => points.map((p) => ({ at: p.measuredAt, value: p.value })), [points])

  return (
    <View className="mt-3 overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      <View className="flex-row items-end justify-between gap-3 p-4 pb-2">
        <View>
          <Text className="text-xs uppercase tracking-wider text-dark-300">{t('bodyweight.title')}</Text>
          {latest ? (
            <Text className="mt-1 text-3xl font-bold text-dark-100">
              {num(shown(latest.value))}
              <Text className="text-base font-semibold text-dark-300"> {unit}</Text>
            </Text>
          ) : (
            <Text className="mt-2 text-sm text-dark-300">{t('bodyweight.notRecorded')}</Text>
          )}
        </View>
        {bmi != null && (
          <View className="items-end">
            <Text className="text-xs uppercase tracking-wider text-dark-300">{t('bodyweight.bmi')}</Text>
            <Text className="mt-1 text-2xl font-bold text-dark-100">{num(bmi)}</Text>
            <Text className={`mt-0.5 text-xs font-medium ${bmiBand(bmi).tone}`}>{t(bmiBand(bmi).label)}</Text>
          </View>
        )}
      </View>
      {latest && bmi == null && <Text className="px-4 pb-1 text-xs text-dark-400">{t('bodyweight.addHeight')}</Text>}
      {/* Not from zero, with a minimum span so a steady weight looks steady */}
      <TrendChart
        points={trend}
        format={(kg) => `${num(shown(kg))} ${unit}`}
        baseline="auto"
        minSpan={2}
        valueHeader={t('bodyweight.valueHeader')}
        empty={<Text className="text-xs text-dark-400">{t('bodyweight.empty')}</Text>}
        singleHint={t('bodyweight.single')}
      />
    </View>
  )
}
