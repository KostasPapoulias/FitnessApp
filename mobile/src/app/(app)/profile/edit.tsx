import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import {
  BirthDateField, DateParts, LIMITS, NumberField, num, resolveBirthDate, toDateParts, within,
} from '../../../components/forms/Fields'
import { ChipRow, FieldLabel } from '../../../components/profile/bits'
import { MessageKey, useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { cmToFeetInches, feetInchesToCm, kgToLb, lbToKg } from '../../../services/onboarding.service'
import { useAuthStore } from '../../../store/useAuthStore'
import { useProfileStore } from '../../../store/useProfileStore'
import { useThemeColors } from '../../../theme/useThemeColors'

// Values only; each label is a dictionary key built from its value
const SEXES = ['male', 'female', 'other', 'prefer_not_to_say'] as const
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const
const GOALS = ['hypertrophy', 'strength', 'endurance', 'weight_loss'] as const
type Sex = typeof SEXES[number]
type Level = typeof LEVELS[number]
type Goal = typeof GOALS[number]

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null

/**
 * Edit profile, ported from the web Profile's EditProfileModal. The same
 * fields and checks as onboarding (components/forms/Fields.tsx), so the two
 * can't drift. Height and weight are typed in your units and saved metric.
 * Sex lives here now (it picks the body drawn on Home).
 *
 * The form's state starts from the store's copy once, when the modal opens:
 * that's what the `useState(() => ...)` initialisers do.
 */
export default function EditProfile() {
  const { t } = useT()
  const colors = useThemeColors()
  const stored = useProfileStore((s) => s.data)
  const authUser = useAuthStore((s) => s.user)
  const profile = stored?.profile ?? authUser?.profile ?? null
  const imperial = (stored?.settings ?? authUser?.settings)?.preferredUnit === 'imperial'

  const [name, setName] = useState(profile?.name ?? '')
  const [birth, setBirth] = useState<DateParts>(() => toDateParts(profile?.birthDate))
  const [sex, setSex] = useState<Sex | null>(oneOf(SEXES, profile?.gender))
  const [level, setLevel] = useState<Level | null>(oneOf(LEVELS, profile?.fitnessLevel))
  const [goal, setGoal] = useState<Goal | null>(oneOf(GOALS, profile?.goal))
  const [days, setDays] = useState<number | null>(profile?.trainingDaysPerWeek ?? null)
  const [years, setYears] = useState(profile?.experienceYears != null ? String(profile.experienceYears) : '')
  // Shown in the athlete's unit; always stored metric
  const [cm, setCm] = useState(profile?.height != null ? String(Math.round(profile.height)) : '')
  const [kg, setKg] = useState(profile?.weight != null ? String(profile.weight) : '')
  const [feet, setFeet] = useState(profile?.height != null ? String(cmToFeetInches(profile.height).feet) : '')
  const [inches, setInches] = useState(profile?.height != null ? String(cmToFeetInches(profile.height).inches) : '')
  const [lb, setLb] = useState(profile?.weight != null ? String(Math.round(kgToLb(profile.weight) * 10) / 10) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const birthResolved = resolveBirthDate(birth)
  const heightCm = imperial
    ? within(num(feet), LIMITS.feet) && within(num(inches), LIMITS.inches) ? feetInchesToCm(num(feet)!, num(inches)!) : null
    : within(num(cm), LIMITS.cm) ? num(cm) : null
  const weightKg = imperial
    ? within(num(lb), LIMITS.lb) ? lbToKg(num(lb)!) : null
    : within(num(kg), LIMITS.kg) ? num(kg) : null
  const birthEmpty = birth.day === '' && birth.month === '' && birth.year === ''
  const yearsValue = num(years)

  // Bodyweight can't be cleared once set (calisthenics scoring needs it)
  const valid =
    name.trim() !== '' &&
    weightKg !== null &&
    heightCm !== null &&
    (birthEmpty || birthResolved.date !== null) &&
    (years.trim() === '' || within(yearsValue, LIMITS.years))

  const save = async () => {
    if (!valid || saving) return
    setSaving(true)
    setError('')
    try {
      await useProfileStore.getState().saveProfile({
        name: name.trim(),
        gender: sex ?? undefined,
        fitnessLevel: level ?? undefined,
        goal: goal ?? undefined,
        height: Math.round(heightCm! * 10) / 10,
        weight: Math.round(weightKg! * 10) / 10,
        ...(birthResolved.date ? { birthDate: birthResolved.date.toISOString() } : {}),
        ...(days != null ? { trainingDaysPerWeek: days } : {}),
        ...(yearsValue != null ? { experienceYears: yearsValue } : {}),
      })
      router.back()
    } catch (err) {
      setError(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
      setSaving(false)
    }
  }

  const label = (prefix: string) => (v: string) => t(`${prefix}.${v}` as MessageKey)

  return (
    <KeyboardAwareScrollView
      className="flex-1 bg-dark-900"
      contentContainerClassName="gap-5 px-4 pb-16 pt-4"
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
    >
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text className="text-[17px] text-brand-teal">{t('common.cancel')}</Text>
            </Pressable>
          ),
          headerRight: () =>
            saving ? (
              <ActivityIndicator color={colors.teal} />
            ) : (
              <Pressable onPress={save} disabled={!valid} hitSlop={8} accessibilityRole="button">
                <Text className={`text-[17px] font-semibold ${valid ? 'text-brand-teal' : 'text-dark-400'}`}>{t('common.save')}</Text>
              </Pressable>
            ),
        }}
      />

      {error ? <Text className="text-sm text-brand-red">{error}</Text> : null}

      <View>
        <FieldLabel>{t('field.name')}</FieldLabel>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('field.namePlaceholder')}
          placeholderTextColor={colors.neutral[500]}
          autoCapitalize="words"
          className={`rounded-btn border bg-dark-700 px-4 py-3 text-base text-dark-100 ${name.trim() ? 'border-dark-600' : 'border-brand-red'}`}
        />
      </View>

      <BirthDateField value={birth} onChange={setBirth} error={birthResolved.error} />

      {imperial ? (
        <>
          <View>
            <FieldLabel>{t('field.height')}</FieldLabel>
            <View className="flex-row gap-2.5">
              <NumberField value={feet} onChange={setFeet} unit="ft" placeholder="5" limits={LIMITS.feet} />
              <NumberField value={inches} onChange={setInches} unit="in" placeholder="10" limits={LIMITS.inches} />
            </View>
          </View>
          <View className="flex-row">
            <NumberField label={t('field.weight')} value={lb} onChange={setLb} unit="lb" placeholder="165" limits={LIMITS.lb} decimal />
          </View>
        </>
      ) : (
        <View className="flex-row gap-2.5">
          <NumberField label={t('field.height')} value={cm} onChange={setCm} unit="cm" placeholder="175" limits={LIMITS.cm} />
          <NumberField label={t('field.weight')} value={kg} onChange={setKg} unit="kg" placeholder="75" limits={LIMITS.kg} decimal />
        </View>
      )}

      <View>
        <FieldLabel>{t('field.sex')}</FieldLabel>
        <ChipRow options={SEXES.map((v) => ({ value: v, label: label('sex')(v) }))} value={sex} onChange={(v) => v && setSex(v)} columns={2} />
        <Text className="mt-1.5 text-xs text-dark-400">{t('profile.sexHint')}</Text>
      </View>

      <View>
        <FieldLabel>{t('field.fitnessLevel')}</FieldLabel>
        <ChipRow options={LEVELS.map((v) => ({ value: v, label: label('level')(v) }))} value={level} onChange={(v) => v && setLevel(v)} />
      </View>

      <View>
        <FieldLabel>{t('field.goal')}</FieldLabel>
        <ChipRow options={GOALS.map((v) => ({ value: v, label: label('goal')(v) }))} value={goal} onChange={(v) => v && setGoal(v)} columns={2} />
      </View>

      <View>
        <FieldLabel optional={t('common.optional')}>{t('field.daysPerWeek')}</FieldLabel>
        <View className="flex-row gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => {
            const on = days === d
            return (
              <Pressable
                key={d}
                onPress={() => setDays(on ? null : d)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                className={`h-11 flex-1 items-center justify-center rounded-btn border ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-700'}`}
              >
                <Text className={`text-sm font-semibold ${on ? 'text-black' : 'text-dark-300'}`}>{d}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      <View className="flex-row">
        <NumberField
          label={`${t('field.yearsTraining')} ${t('common.optional')}`}
          value={years}
          onChange={setYears}
          unit={t('unit.years')}
          placeholder="2.5"
          limits={LIMITS.years}
          decimal
        />
      </View>
    </KeyboardAwareScrollView>
  )
}
