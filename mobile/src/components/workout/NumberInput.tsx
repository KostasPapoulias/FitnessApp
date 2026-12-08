import { useState } from 'react'
import { StyleProp, TextInput, TextStyle } from 'react-native'
import { useT } from '../../i18n'
import { NumberKind, parseNumber } from '../../lib/workout'

/**
 * A number you can tap and type, between the −/+ buttons.
 *
 * Why a draft: while typing, the text is allowed to be half a number ("62,"
 * or empty). Writing that to the store on every keystroke would turn it into
 * 0 or NaN. So the field keeps its own text while focused, and commits a
 * parsed, clamped number on blur or "done". Anything unreadable keeps the old value.
 *
 * When not focused it simply shows the store's value, so the −/+ buttons
 * and the chips update it instantly.
 */
export function NumberInput({
  value, onChange, kind, accessibilityLabel, className = '', style,
}: {
  value: number
  onChange: (value: number) => void
  kind: NumberKind
  accessibilityLabel: string
  className?: string
  style?: StyleProp<TextStyle>
}) {
  const { intl } = useT()
  const [draft, setDraft] = useState<string | null>(null)

  // 62.5 → "62,5" in Greek
  const shown = value.toLocaleString(intl, { maximumFractionDigits: 2, useGrouping: false })

  const commit = () => {
    if (draft != null) {
      const parsed = parseNumber(draft, kind)
      if (parsed != null && parsed !== value) onChange(parsed)
    }
    setDraft(null)
  }

  return (
    <TextInput
      value={draft ?? shown}
      onChangeText={setDraft}
      // Select everything on focus, so typing replaces the number
      selectTextOnFocus
      onFocus={() => setDraft(shown)}
      onBlur={commit}
      onSubmitEditing={commit}
      keyboardType={kind === 'weight' ? 'decimal-pad' : 'number-pad'}
      returnKeyType="done"
      maxLength={7}
      accessibilityLabel={accessibilityLabel}
      className={`p-0 text-center font-extrabold text-dark-100 ${className}`}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
    />
  )
}
