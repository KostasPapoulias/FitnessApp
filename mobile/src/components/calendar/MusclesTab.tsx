import { ActivityIndicator, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { MusclesData } from '../../services/calendar.service'
import { useCalendarStore } from '../../store/useCalendarStore'
import { useThemeColors } from '../../theme/useThemeColors'
import { AlertTriangleIcon } from '../icons'

/** Sets in a week: none, then teal getting stronger every 5 */
const cellClass = (n: number) =>
  n === 0 ? 'bg-dark-700' : n <= 5 ? 'bg-brand-teal/25' : n <= 10 ? 'bg-brand-teal/50' : n <= 15 ? 'bg-brand-teal/75' : 'bg-brand-teal'

const STATUS: Record<MusclesData['muscleRows'][number]['status'], string> = {
  neglected: 'bg-brand-red',
  overloaded: 'bg-brand-orange',
  balanced: 'bg-brand-green',
}

/**
 * Muscles: sets per muscle for each of the last 8 weeks, a dot for the
 * server's verdict (neglected / overloaded / balanced), and its insight,
 * which arrives already translated.
 */
export function MusclesTab() {
  const { t } = useT()
  const { teal } = useThemeColors()
  const muscles = useCalendarStore((s) => s.muscles)

  return (
    <View>
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-[15px] font-bold text-dark-100">{t('calendar.muscleBalance')}</Text>
        <Text className="text-xs text-dark-300">{t('calendar.setsLast8')}</Text>
      </View>
      <Text className="mb-3.5 text-xs leading-relaxed text-dark-400">{t('calendar.muscleBlurb')}</Text>

      {!muscles ? (
        <ActivityIndicator className="mt-8" color={teal} />
      ) : (
        <>
          <View className="rounded-card border border-dark-600 bg-dark-800 px-3 py-3.5">
            <View className="mb-1.5 flex-row" style={{ gap: 3, paddingLeft: 80 }}>
              {muscles.weekHeads.map((w, i) => (
                <Text key={i} className="flex-1 text-center text-[9px] text-dark-400">{w}</Text>
              ))}
            </View>
            <View style={{ gap: 6 }}>
              {muscles.muscleRows.map((row) => (
                <View key={row.name} className="flex-row items-center" style={{ gap: 3 }}>
                  <View style={{ width: 77 }} className="flex-row items-center gap-1.5">
                    <View className={`h-1.5 w-1.5 rounded-full ${STATUS[row.status]}`} />
                    <Text numberOfLines={1} className="flex-1 text-xs text-dark-200">{row.name}</Text>
                  </View>
                  {row.cells.map((n, ci) => (
                    <View
                      key={ci}
                      accessibilityLabel={t('calendar.cellTooltip', { muscle: row.name, week: ci - 7, sets: n })}
                      className={`h-[22px] flex-1 items-center justify-center rounded ${cellClass(n)}`}
                    >
                      <Text className={`text-[10px] font-bold ${n > 10 ? 'text-dark-900' : 'text-dark-300'}`}>{n || ''}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>

          <View className="mt-4 flex-row gap-2.5 rounded-card border border-brand-yellow/35 bg-brand-yellow/10 p-3.5">
            <AlertTriangleIcon className="h-5 w-5 text-brand-yellow" />
            <View className="flex-1">
              <Text className="mb-0.5 text-sm font-bold text-brand-yellow">{t('calendar.imbalance')}</Text>
              <Text className="text-xs leading-relaxed text-dark-200">{muscles.muscleInsight}</Text>
            </View>
          </View>
        </>
      )}
    </View>
  )
}
