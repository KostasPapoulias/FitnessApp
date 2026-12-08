import { router } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView, KeyboardToolbar } from 'react-native-keyboard-controller'
import { Button } from '../../../components/Button'
import { useTabBarClearance } from '../../../components/workout/ContinueTray'
import { MessageKey, useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { Experience, liftName, Receive, Start, variantKey } from '../../../lib/weightlifting'
import { parseNumber } from '../../../lib/workout'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'

const EXPERIENCES: { id: Experience; label: MessageKey; blurb: MessageKey }[] = [
  { id: 'beginner', label: 'level.beginner', blurb: 'wl.exp.beginnerBlurb' },
  { id: 'intermediate', label: 'level.intermediate', blurb: 'wl.exp.intermediateBlurb' },
  { id: 'advanced', label: 'level.advanced', blurb: 'wl.exp.advancedBlurb' },
]

/**
 * The records the setup asks for, by catalogue name with the variant the
 * record is kept under: the competition lifts, the power versions, and the
 * strength maxes the pulls and squats are planned from.
 */
const FIELDS: { name: string; start: Start | null; receive: Receive | null }[] = [
  { name: 'Snatch', start: 'floor', receive: 'squat' },
  { name: 'Clean & Jerk', start: null, receive: null },
  { name: 'Clean', start: 'floor', receive: 'squat' },
  { name: 'Jerk', start: 'front', receive: 'split' },
  { name: 'Power Snatch', start: 'floor', receive: 'power' },
  { name: 'Power Clean', start: 'floor', receive: 'power' },
  { name: 'Barbell Front Squat', start: null, receive: null },
  { name: 'Barbell Full Squat', start: null, receive: null },
  { name: 'Barbell Deadlift', start: null, receive: null },
]
const fieldKey = (f: { name: string; start: string | null; receive: string | null }) =>
  `${f.name}#${variantKey(f.start, f.receive)}`

/**
 * Weightlifting setup: how experienced you are, and the bests you already know.
 * Both feed the estimates: from a 120 kg front squat an advanced lifter is
 * likely to clean ~110, a beginner far less. Every field is optional.
 */
export default function WeightliftingSetup() {
  const { t } = useT()
  const colors = useThemeColors()
  const bottom = useTabBarClearance()
  const summary = useWeightliftingStore((s) => s.summary)
  const lifts = useWeightliftingStore((s) => s.lifts)
  const [experience, setExperience] = useState<Experience | null>(summary?.experience ?? null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!summary) void useWeightliftingStore.getState().load()
  }, [summary])

  const idByName = useMemo(() => new Map(lifts.map((l) => [l.name, l.id])), [lifts])

  // Prefill once the summary is there: what was entered before, as text
  const entered = useMemo(() => {
    const out: Record<string, string> = {}
    for (const f of FIELDS) {
      const id = idByName.get(f.name)
      const record = summary?.records.find(
        (r) => r.exerciseId === id && r.variant === variantKey(f.start, f.receive) && r.reps === 1,
      )
      if (record) out[fieldKey(f)] = String(record.weight)
    }
    return out
  }, [summary, idByName])
  const valueOf = (key: string) => values[key] ?? entered[key] ?? ''
  const chosenExperience = experience ?? summary?.experience ?? null

  const save = async () => {
    if (!chosenExperience) return
    setSaving(true)
    try {
      await useWeightliftingStore.getState().saveProfile(
        chosenExperience,
        FIELDS.flatMap((f) => {
          const exerciseId = idByName.get(f.name)
          if (!exerciseId) return []
          // Empty clears the record; unreadable text is left as it was
          const text = valueOf(fieldKey(f)).trim()
          const weight = text === '' ? null : parseNumber(text, 'weight')
          if (text !== '' && weight == null) return []
          return [{ exerciseId, start: f.start, receive: f.receive, weight: weight && weight > 0 ? weight : null }]
        }),
      )
      router.back()
    } catch (err) {
      Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <View className="flex-1 bg-dark-900">
      <KeyboardAwareScrollView
        bottomOffset={60}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-5 pt-2"
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('wl.experienceTitle')}</Text>
        <View className="gap-2.5">
          {EXPERIENCES.map((e) => {
            const on = chosenExperience === e.id
            return (
              <Pressable
                key={e.id}
                onPress={() => setExperience(e.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                className={`flex-row items-center gap-3 rounded-card border bg-dark-800 px-4 py-3 active:opacity-80 ${on ? 'border-brand-teal' : 'border-dark-600'}`}
              >
                <View className="flex-1">
                  <Text className="text-[15px] font-bold text-dark-100">{t(e.label)}</Text>
                  <Text className="mt-0.5 text-xs text-dark-300">{t(e.blurb)}</Text>
                </View>
                {on ? (
                  <View className="h-6 w-6 items-center justify-center rounded-full bg-brand-teal">
                    <Text className="text-xs font-extrabold text-black">✓</Text>
                  </View>
                ) : (
                  <View className="h-6 w-6 rounded-full border-[1.5px] border-dark-500" />
                )}
              </Pressable>
            )
          })}
        </View>
        <Text className="mb-6 mt-2 text-xs leading-relaxed text-dark-400">{t('wl.experienceWhy')}</Text>

        <Text className="mb-1 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('wl.recordsTitle')}</Text>
        <Text className="mb-3 text-xs leading-relaxed text-dark-400">{t('wl.recordsHint')}</Text>
        <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
          {FIELDS.map((f, i) => {
            const key = fieldKey(f)
            const lift = lifts.find((l) => l.id === idByName.get(f.name))
            // An estimate as the placeholder on the lifts that define a max:
            // a starting point, never saved unless typed
            const max = lift?.liftMeta?.max && lift.liftBase ? summary?.maxes[lift.liftBase] : undefined
            const label = lift ? liftName(lift) : f.name
            return (
              <View
                key={key}
                className={`flex-row items-center gap-3 px-4 py-2.5 ${i < FIELDS.length - 1 ? 'border-b border-dark-700' : ''}`}
              >
                <Text className="flex-1 text-sm text-dark-100">{label}</Text>
                <TextInput
                  value={valueOf(key)}
                  onChangeText={(text) => setValues((v) => ({ ...v, [key]: text }))}
                  placeholder={max?.source === 'estimate' ? `~${max.weight}` : '—'}
                  placeholderTextColor={colors.neutral[400]}
                  keyboardType="decimal-pad"
                  maxLength={6}
                  accessibilityLabel={label}
                  className="w-20 rounded-btn border border-dark-600 bg-dark-700 px-3 py-2 text-right text-base font-bold text-dark-100"
                />
              </View>
            )
          })}
        </View>
      </KeyboardAwareScrollView>

      <View className="absolute left-5 right-5" style={{ bottom }}>
        <Button label={t('wl.save')} onPress={save} loading={saving} disabled={!chosenExperience || lifts.length === 0} />
      </View>
      <KeyboardToolbar doneText={t('common.done')} showArrows={false} />
    </View>
  )
}
