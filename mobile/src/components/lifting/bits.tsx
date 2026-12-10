import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import type { SetMark } from '../../lib/liftLog'
import { Feel, FEEL_LABEL, FEELS } from '../../lib/weightlifting'
import { useThemeColors } from '../../theme/useThemeColors'

/**
 * Small building blocks of the lifting screens. Colours that change with the
 * theme come from useThemeColors() (feel colours are props, not classes);
 * everything else is className.
 */

/** iOS-style segmented control: one option on */
export function Segmented<T extends string>({
  options, value, onChange, label, size = 'md',
}: {
  options: readonly T[]
  value: T | null
  onChange: (v: T) => void
  label?: (v: T) => string
  size?: 'sm' | 'md'
}) {
  return (
    <View className="flex-row rounded-[10px] bg-dark-700 p-[3px]">
      {options.map((o) => {
        const on = o === value
        return (
          <Pressable
            key={o}
            onPress={() => onChange(o)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            className={`flex-1 items-center justify-center rounded-lg ${size === 'sm' ? 'h-7 px-2' : 'h-8 px-1'} ${on ? 'bg-dark-500' : ''}`}
          >
            <Text className={`text-[13px] ${on ? 'font-semibold text-dark-100' : 'text-dark-300'}`}>{label ? label(o) : o}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Easy · Good · Solid · Hard · Max; tapping the chosen one clears it */
export function FeelPicker({ value, onChange }: { value: Feel | null; onChange: (f: Feel | null) => void }) {
  const { t } = useT()
  const colors = useThemeColors()
  return (
    <View className="flex-row gap-1 rounded-[10px] bg-dark-700 p-[3px]">
      {FEELS.map((f) => {
        const on = f === value
        return (
          <Pressable
            key={f}
            onPress={() => onChange(on ? null : f)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            className="h-8 flex-1 items-center justify-center rounded-lg"
            style={on ? { backgroundColor: colors.feel[f] } : undefined}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              className={`px-0.5 text-[13px] ${on ? 'font-semibold' : 'text-dark-300'}`}
              style={on ? { color: colors.feelText[f] } : undefined}
            >
              {t(FEEL_LABEL[f])}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A filled feel chip ("Hard") */
export function FeelChip({ feel }: { feel: Feel }) {
  const { t } = useT()
  const colors = useThemeColors()
  return (
    <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: colors.feel[feel] }}>
      <Text className="text-xs font-semibold" style={{ color: colors.feelText[feel] }}>{t(FEEL_LABEL[feel])}</Text>
    </View>
  )
}

/** One mark per set: a dot when made, a cross when missed */
export function MarkDots({ marks, reps }: { marks: Pick<SetMark, 'made'>[]; reps: number }) {
  return (
    <View className="flex-row items-center justify-end gap-[5px]">
      {marks.map((m, i) => (m.made >= reps ? <MadeDot key={i} /> : <MissCross key={i} />))}
    </View>
  )
}

export const MadeDot = ({ size = 11 }: { size?: number }) => (
  <View className="rounded-full bg-brand-teal" style={{ width: size, height: size }} />
)

export function MissCross({ size = 12 }: { size?: number }) {
  const colors = useThemeColors()
  return (
    <Text style={{ color: colors.miss, fontSize: size + 2, lineHeight: size + 4, fontWeight: '700' }} accessibilityLabel="missed">
      ✕
    </Text>
  )
}

/** A small uppercase section label */
export const Caption = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <Text className={`text-[13px] uppercase tracking-[0.6px] text-dark-300 ${className}`}>{children}</Text>
)

/** A big stat with its label */
export const StatTile = ({ value, label, accent, sub }: { value: string; label: string; accent?: boolean; sub?: string }) => (
  <View className="flex-1 rounded-card bg-dark-800 p-3">
    <Text className={`text-[26px] font-bold ${accent ? 'text-brand-teal' : 'text-dark-100'}`} style={{ fontVariant: ['tabular-nums'] }}>
      {value}
    </Text>
    <Text className="text-[13px] text-dark-300">{label}</Text>
    {sub ? <Text className="mt-0.5 text-xs text-dark-300">{sub}</Text> : null}
  </View>
)
