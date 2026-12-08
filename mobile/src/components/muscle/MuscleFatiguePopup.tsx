import { useState } from 'react'
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { fatigueBand } from '../../lib/fatigueColors'
import { useFatigueStore, useSelectedMuscle } from '../../store/useFatigueStore'
import { useThemeColors } from '../../theme/useThemeColors'

type T = ReturnType<typeof useT>

/**
 * Time until the muscle is recovered. A plain function, not in the component
 * body: React's lint rules forbid impure calls like Date.now() during render.
 */
const recoveryLabel = (target: string | null, { t, num }: T) => {
  const hoursLeft = target ? Math.max(0, (new Date(target).getTime() - Date.now()) / 3_600_000) : 0
  const days = Math.round((hoursLeft / 24) * 10) / 10
  if (hoursLeft <= 0) return t('muscle.ready')
  if (hoursLeft < 1) return t('muscle.underHour')
  if (hoursLeft < 24) return t('muscle.hoursLeft', { n: Math.round(hoursLeft) })
  return t('muscle.daysLeft', { n: Number.isInteger(days) ? days : num(days) })
}

/** The four override levels; each dot takes its band's colour from the palette */
const LEVELS = [0, 35, 70, 100]

/**
 * Details of the tapped muscle, with a manual override.
 *
 * Web: an absolutely positioned div plus a backdrop div, inside the page.
 * Here: a React Native <Modal>. It draws above everything, the tab bar
 * included, fades in, and closes with Android's back button (onRequestClose).
 * `transparent` lets our own dimmed backdrop show the page behind it.
 */
export function MuscleFatiguePopup() {
  const translation = useT()
  const { t } = translation
  const muscle = useSelectedMuscle()
  const { fatigue, teal } = useThemeColors()
  const selectMuscle = useFatigueStore((s) => s.selectMuscle)
  const overrideMuscle = useFatigueStore((s) => s.overrideMuscle)
  // Which level is being saved, to show a spinner on that button
  const [saving, setSaving] = useState<number | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)

  const close = () => {
    selectMuscle(null)
    setSaveFailed(false)
  }

  const override = async (muscleId: string, level: number) => {
    setSaving(level)
    setSaveFailed(false)
    try {
      await overrideMuscle(muscleId, level)
    } catch {
      setSaveFailed(true)
    } finally {
      setSaving(null)
    }
  }

  // The palette colour for the server's status
  const color = muscle ? fatigue[muscle.status] : null

  return (
    <Modal visible={muscle != null} transparent animationType="fade" onRequestClose={close}>
      {/* Backdrop: tapping outside the card closes it */}
      <Pressable onPress={close} className="flex-1 items-center justify-center bg-black/60 px-6">
        {muscle && color && (
          // A Pressable with no onPress swallows taps, so taps on the card don't reach the backdrop
          <Pressable className="w-full max-w-[320px] rounded-card border border-dark-600 bg-dark-800 p-4">
            {/* Header */}
            <View className="mb-3 flex-row items-start justify-between">
              <View>
                <Text className="text-base font-bold text-dark-100">{muscle.muscleName}</Text>
                <Text className="text-sm font-medium" style={{ color }}>
                  {t(
                    muscle.status === 'recovered'
                      ? 'muscle.statusRecovered'
                      : muscle.status === 'moderate'
                        ? 'muscle.statusModerate'
                        : 'muscle.statusHigh'
                  )}
                </Text>
              </View>
              {/* hitSlop enlarges the touch area beyond the small "×" */}
              <Pressable onPress={close} hitSlop={12} className="active:opacity-60">
                <Text className="text-2xl leading-6 text-dark-300">×</Text>
              </Pressable>
            </View>

            {/* Fatigue bar */}
            <View className="mb-3">
              <View className="mb-1 flex-row justify-between">
                <Text className="text-xs text-dark-300">{t('muscle.fatigue')}</Text>
                <Text className="text-xs" style={{ color }}>{muscle.fatigueLevel}%</Text>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-dark-700">
                <View className="h-full rounded-full" style={{ width: `${muscle.fatigueLevel}%`, backgroundColor: color }} />
              </View>
            </View>

            {/* Stats */}
            <View className="mb-3 flex-row gap-2">
              <View className="flex-1 items-center rounded-lg bg-dark-700 p-2">
                <Text className="text-xs text-dark-300">{t('muscle.recovery')}</Text>
                <Text className="text-sm font-semibold text-dark-100">
                  {recoveryLabel(muscle.recoveryTargetAt, translation)}
                </Text>
              </View>
              <View className="flex-1 items-center rounded-lg bg-dark-700 p-2">
                <Text className="text-xs text-dark-300">{t('muscle.status')}</Text>
                <Text className="text-sm font-semibold" style={{ color }}>
                  {t(muscle.status === 'recovered' ? 'muscle.go' : muscle.status === 'moderate' ? 'muscle.easy' : 'muscle.rest')}
                </Text>
              </View>
            </View>

            {/* Manual override */}
            <View className="border-t border-dark-600 pt-3">
              <Text className="mb-2 text-xs text-dark-300">{t('muscle.override')}</Text>
              <View className="flex-row gap-2">
                {LEVELS.map((level) => {
                  const active = muscle.fatigueLevel === level
                  return (
                    <Pressable
                      key={level}
                      disabled={saving != null}
                      onPress={() => void override(muscle.muscleId, level)}
                      className={`flex-1 items-center rounded-lg border py-1.5 active:opacity-70 ${
                        active ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-700'
                      }`}
                    >
                      {saving === level ? (
                        <ActivityIndicator size="small" color={active ? '#000' : teal} className="h-[26px]" />
                      ) : (
                        <>
                          <View className="mb-1 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: fatigue[fatigueBand(level)] }} />
                          <Text className={`text-xs font-semibold ${active ? 'text-black' : 'text-dark-300'}`}>
                            {level}%
                          </Text>
                        </>
                      )}
                    </Pressable>
                  )
                })}
              </View>
              {saveFailed && <Text className="mt-2 text-xs text-brand-red">{t('common.saveError')}</Text>}
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  )
}
