import { useRef, useState } from 'react'
import { Text, TextInput, TextInputInstance, View } from 'react-native'
import { MessageKey, useT } from '../../i18n'
import { useThemeColors } from '../../theme/useThemeColors'

/**
 * Shared form fields for Onboarding (and later Edit Profile), ported from
 * frontend/src/components/forms/Fields.tsx. The parsing and validation helpers
 * are unchanged; only the inputs are rebuilt with TextInput.
 * Every field holds a string (Number('') is 0); parsing happens on validate and submit.
 */

export const num = (raw: string): number | null => {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export const within = (v: number | null, { min, max }: { min: number; max: number }) =>
  v !== null && v >= min && v <= max

export const MIN_AGE = 13
export const MAX_AGE = 100

// Bounds in the unit the field displays.
export const LIMITS = {
  cm: { min: 100, max: 260 },
  kg: { min: 25, max: 400 },
  lb: { min: 55, max: 880 },
  feet: { min: 3, max: 8 },
  inches: { min: 0, max: 11 },
  years: { min: 0, max: 80 },
}

/** Border colour: red when invalid, teal while focused, grey otherwise (RN has no :focus). */
const borderClass = (invalid: boolean, focused: boolean) =>
  invalid ? 'border-brand-red' : focused ? 'border-brand-teal' : 'border-dark-600'

const INPUT = 'rounded-btn border bg-dark-700 px-4 py-3 text-base text-dark-100'

export function NumberField({
  value, onChange, unit, placeholder, limits, decimal = false, label,
}: {
  value: string
  onChange: (v: string) => void
  unit?: string
  placeholder: string
  limits: { min: number; max: number }
  decimal?: boolean
  label?: string
}) {
  const { t } = useT()
  const [focused, setFocused] = useState(false)
  const colors = useThemeColors()
  const parsed = num(value)
  // Only flag a value once it is out of range when complete
  const invalid = parsed !== null && !within(parsed, limits)

  return (
    <View className="min-w-0 flex-1">
      {label ? <Text className="mb-1.5 text-xs text-dark-300">{label}</Text> : null}
      <View className="justify-center">
        <TextInput
          value={value}
          placeholder={placeholder}
          placeholderTextColor={colors.neutral[500]}
          // The phone's number pad replaces the web's inputMode
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          onChangeText={(text) => {
            // Filter characters as typed. Greek keyboards type "," as the decimal point
            const cleaned = decimal
              ? text.replace(/[^\d.,]/g, '').replace(',', '.')
              : text.replace(/\D/g, '')
            onChange(cleaned)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className={`${INPUT} ${unit ? 'pr-12' : ''} ${borderClass(invalid, focused)}`}
        />
        {unit ? (
          // Absolutely positioned over the input's right edge, like the web
          <Text pointerEvents="none" className="absolute right-4 text-sm text-dark-400">
            {unit}
          </Text>
        ) : null}
      </View>
      {invalid ? (
        <Text className="mt-1.5 text-xs text-brand-red">
          {t('field.outOfRange', { min: limits.min, max: limits.max, unit: unit ? ` ${unit}` : '' })}
        </Text>
      ) : null}
    </View>
  )
}

function DatePart({
  value, onChange, placeholder, maxLength, flex, inputRef, onFilled,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  maxLength: number
  flex: number
  inputRef?: React.Ref<TextInputInstance>
  onFilled?: () => void
}) {
  const [focused, setFocused] = useState(false)
  const colors = useThemeColors()
  return (
    <TextInput
      ref={inputRef}
      value={value}
      placeholder={placeholder}
      placeholderTextColor={colors.neutral[500]}
      keyboardType="number-pad"
      maxLength={maxLength}
      onChangeText={(text) => {
        const digits = text.replace(/\D/g, '').slice(0, maxLength)
        onChange(digits)
        // Auto-advance to the next box when full
        if (digits.length === maxLength) onFilled?.()
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{ flex, letterSpacing: 2 }}
      className={`${INPUT} text-center ${borderClass(false, focused)}`}
    />
  )
}

export interface DateParts { day: string; month: string; year: string }

/** Birth-date validation errors, as message keys translated where shown. */
export type BirthDateError =
  | ''
  | Extract<MessageKey, 'birth.badMonth' | 'birth.badDay' | 'birth.noSuchDate' | 'birth.tooYoung' | 'birth.checkYear'>

/** Three day/month/year fields to a date, or the reason they aren't one. */
export const resolveBirthDate = ({ day, month, year }: DateParts): {
  date: Date | null; error: BirthDateError
} => {
  const d = num(day), m = num(month), y = num(year)
  if (d === null || m === null || y === null) return { date: null, error: '' }
  if (m < 1 || m > 12) return { date: null, error: 'birth.badMonth' }
  if (d < 1 || d > 31) return { date: null, error: 'birth.badDay' }
  if (year.length < 4) return { date: null, error: '' }

  const date = new Date(y, m - 1, d)
  // Reject dates the Date constructor would roll over (31 February)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return { date: null, error: 'birth.noSuchDate' }
  }

  const age = (Date.now() - date.getTime()) / (365.2425 * 24 * 60 * 60 * 1000)
  if (age < MIN_AGE) return { date: null, error: 'birth.tooYoung' }
  if (age > MAX_AGE) return { date: null, error: 'birth.checkYear' }

  return { date, error: '' }
}

/** Splits a stored ISO date back into the three edit fields. */
export const toDateParts = (iso: string | null | undefined): DateParts => {
  if (!iso) return { day: '', month: '', year: '' }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { day: '', month: '', year: '' }
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: String(d.getMonth() + 1).padStart(2, '0'),
    year: String(d.getFullYear()),
  }
}

/** Day / month / year boxes (not a date picker: their order follows the app's language, not the phone's). */
export function BirthDateField({ value, onChange, error }: {
  value: DateParts
  onChange: (v: DateParts) => void
  error?: BirthDateError
}) {
  const { t } = useT()
  const monthRef = useRef<TextInputInstance>(null)
  const yearRef = useRef<TextInputInstance>(null)

  return (
    <View>
      <Text className="mb-1.5 text-xs text-dark-300">{t('field.dateOfBirth')}</Text>
      <View className="flex-row gap-2.5">
        <DatePart value={value.day} placeholder={t('field.dayPlaceholder')} maxLength={2} flex={1}
                  onChange={(day) => onChange({ ...value, day })}
                  onFilled={() => monthRef.current?.focus()} />
        <DatePart value={value.month} placeholder={t('field.monthPlaceholder')} maxLength={2} flex={1}
                  inputRef={monthRef}
                  onChange={(month) => onChange({ ...value, month })}
                  onFilled={() => yearRef.current?.focus()} />
        <DatePart value={value.year} placeholder={t('field.yearPlaceholder')} maxLength={4} flex={1.4}
                  inputRef={yearRef}
                  onChange={(year) => onChange({ ...value, year })} />
      </View>
      {error ? <Text className="mt-1.5 text-xs text-brand-red">{t(error, { min: MIN_AGE })}</Text> : null}
    </View>
  )
}
