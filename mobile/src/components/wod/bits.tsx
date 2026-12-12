import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { MessageKey, Params, useT } from '../../i18n'
import { clockText, FORMAT_LABEL, repsIn, WodFormat, WodMovement, WodResult, WodSpec } from '../../lib/wod'
import { StepButton } from '../workout/Stepper'

/**
 * What the WOD screens share: how a WOD, a movement and a score read, and
 * the small inputs of the builder and the result form.
 */

type T = (key: MessageKey, params?: Params) => string

/** "AMRAP 20 min", "21-15-9 for time · cap 10 min", "EMOM 10 min", "Every 2:00 × 5"… */
export function specLine(spec: WodSpec, t: T): string {
  const min = (s: number) => (s % 60 ? clockText(s) : String(s / 60))
  const cap = spec.capSec ? ` · ${t('wod.line.cap', { min: min(spec.capSec) })}` : ''
  switch (spec.format) {
    case 'amrap':
      return t('wod.line.amrap', { min: min(spec.capSec ?? 0) })
    case 'fortime':
      return (spec.scheme?.length
        ? t('wod.line.scheme', { scheme: spec.scheme.join('-') })
        : (spec.rounds ?? 1) > 1 ? t('wod.line.rounds', { n: spec.rounds ?? 1 }) : t('wod.fmt.fortime')) + cap
    case 'emom':
      return (spec.intervalSec ?? 60) === 60
        ? t('wod.line.emom', { min: spec.rounds ?? 0 })
        : t('wod.line.every', { every: clockText(spec.intervalSec ?? 60), n: spec.rounds ?? 0 })
    case 'intervals':
      return t('wod.line.intervals', { n: spec.rounds ?? 8, work: spec.workSec ?? 20, rest: spec.restSec ?? 10 })
    case 'deathby':
      return t('wod.line.deathby', { every: clockText(spec.intervalSec ?? 60) }) + cap
  }
}

/** "21 Thruster · 43 kg", "400 m Run", "15 cal Rowing"; `round` picks the scheme's reps */
export function movementLine(m: WodMovement, spec: WodSpec, t: T, round?: number): string {
  const reps = round != null ? repsIn(spec, m, round) : spec.scheme?.length ? null : m.reps
  const amount = m.distanceM
    ? `${m.distanceM} m`
    : m.calories ? t('wod.unit.cal', { n: m.calories })
    : m.seconds ? clockText(m.seconds)
    : reps ? String(reps) : ''
  const load = m.weightKg ? ` · ${m.weightKg} kg` : ''
  const note = m.note ? ` (${m.note})` : ''
  return `${amount ? `${amount} ` : ''}${m.name}${load}${note}`
}

/** The score as it's said: "4:12", "17 + 2", "CAP 2 + 5", "10 / 10" */
export function scoreText(r: Pick<WodResult, 'format' | 'timeSec' | 'rounds' | 'reps' | 'finished'>, t: T): string {
  const roundsReps = r.reps ? t('wod.score.roundsReps', { r: r.rounds ?? 0, reps: r.reps }) : t('wod.score.rounds', { r: r.rounds ?? 0 })
  if (r.format === 'fortime') return r.finished ? clockText(r.timeSec ?? 0) : `${t('wod.score.cap')} ${roundsReps}`
  return roundsReps
}

/** The format as a small tag */
export function FormatTag({ format }: { format: WodFormat }) {
  const { t } = useT()
  return (
    <View className="rounded-badge bg-brand-teal/10 px-2 py-0.5">
      <Text className="text-[11px] font-bold text-brand-teal">{t(FORMAT_LABEL[format])}</Text>
    </View>
  )
}

/** A number between −/+ buttons, with a label and how it's shown ("12 min") */
export function NumStep({
  label, value, onChange, step = 1, min = 0, max = 999, show,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  step?: number
  min?: number
  max?: number
  show?: (n: number) => string
}) {
  return (
    <View className="flex-row items-center justify-between py-2">
      <Text className="flex-1 text-[15px] text-dark-100">{label}</Text>
      <View className="flex-row items-center gap-3">
        <StepButton label="−" onPress={() => onChange(Math.max(min, value - step))} disabled={value <= min} accessibilityLabel={`${label} −`} />
        <Text className="min-w-[64px] text-center text-[17px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
          {show ? show(value) : value}
        </Text>
        <StepButton label="+" onPress={() => onChange(Math.min(max, value + step))} disabled={value >= max} accessibilityLabel={`${label} +`} />
      </View>
    </View>
  )
}

/**
 * A small typed number (reps, kg, m, cal). Empty means "not set" (null),
 * not 0. Like NumberInput, it keeps its own text while focused and only
 * commits a parsed value on blur, so "42," never becomes NaN.
 */
export function MiniNumber({
  label, value, onChange, decimals = false, placeholder,
}: {
  label: string
  value: number | null | undefined
  onChange: (n: number | null) => void
  decimals?: boolean
  placeholder?: string
}) {
  const { intl } = useT()
  const [draft, setDraft] = useState<string | null>(null)
  const shown = value != null ? value.toLocaleString(intl, { maximumFractionDigits: 2, useGrouping: false }) : ''
  const commit = () => {
    if (draft != null) {
      const text = draft.trim().replace(',', '.')
      const n = Number(text)
      if (text === '') onChange(null)
      else if (Number.isFinite(n) && n >= 0) onChange(decimals ? Math.round(n * 100) / 100 : Math.round(n))
    }
    setDraft(null)
  }
  return (
    <View className="flex-1 items-center rounded-lg bg-dark-700 px-1 py-1.5">
      <TextInput
        value={draft ?? shown}
        onChangeText={setDraft}
        onFocus={() => setDraft(shown)}
        onBlur={commit}
        onSubmitEditing={commit}
        selectTextOnFocus
        placeholder={placeholder ?? '–'}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
        returnKeyType="done"
        maxLength={6}
        accessibilityLabel={label}
        className="w-full p-0 text-center text-[15px] font-bold text-dark-100"
        style={{ fontVariant: ['tabular-nums'] }}
      />
      <Text className="mt-0.5 text-[10px] font-semibold uppercase text-dark-300">{label}</Text>
    </View>
  )
}

/** Pills to pick one of a few options (wraps, unlike Segmented) */
export function ChoicePills<V extends string>({
  options, value, onChange, label,
}: {
  options: readonly V[]
  value: V
  onChange: (v: V) => void
  label: (v: V) => string
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((o) => {
        const on = o === value
        return (
          <Pressable
            key={o}
            onPress={() => onChange(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            className={`rounded-full border px-3.5 py-2 active:opacity-70 ${on ? 'border-brand-teal bg-brand-teal/15' : 'border-dark-600 bg-dark-800'}`}
          >
            <Text className={`text-sm font-semibold ${on ? 'text-brand-teal' : 'text-dark-200'}`}>{label(o)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export const SectionTitle = ({ children }: { children: string }) => (
  <Text className="mb-2 mt-5 text-[11px] font-bold tracking-[1.4px] text-dark-300">{children}</Text>
)
