import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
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

/**
 * Made and missed, drawn the same size so a row of marks lines up: a filled
 * teal dot, and a red ✕ drawn with two strokes (a text glyph sat off-centre
 * and changed with the font). The charts use the same shapes.
 */
export const MadeDot = ({ size = 11 }: { size?: number }) => (
  <View className="rounded-full bg-brand-teal" style={{ width: size, height: size }} accessibilityLabel="made" />
)

export function MissCross({ size = 11 }: { size?: number }) {
  const colors = useThemeColors()
  const p = size * 0.12
  return (
    <Svg width={size} height={size} accessibilityLabel="missed">
      <Line x1={p} y1={p} x2={size - p} y2={size - p} stroke={colors.miss} strokeWidth={Math.max(1.6, size / 6)} strokeLinecap="round" />
      <Line x1={size - p} y1={p} x2={p} y2={size - p} stroke={colors.miss} strokeWidth={Math.max(1.6, size / 6)} strokeLinecap="round" />
    </Svg>
  )
}

/** A gold "PR" pill, with what was beaten when given ("1RM 95 · +4") */
export function PrBadge({ label }: { label?: string }) {
  const colors = useThemeColors()
  return (
    <View className="flex-row items-center rounded-full border px-1.5 py-[1px]" style={{ borderColor: colors.pr }}>
      <Text className="text-[10px] font-bold" style={{ color: colors.pr }}>PR</Text>
      {label ? <Text className="ml-1 text-[11px] font-semibold text-dark-100">{label}</Text> : null}
    </View>
  )
}

/** A red miss pill: ✕ and a count, with the reason(s) when given */
export function MissBadge({ count, label }: { count: number; label?: string }) {
  const colors = useThemeColors()
  return (
    <View className="flex-row items-center gap-1 rounded-full px-1.5 py-[1px]" style={{ backgroundColor: `${colors.miss}1F` }}>
      <MissCross size={8} />
      <Text className="text-[11px] font-semibold" style={{ color: colors.miss }}>
        {count}{label ? ` · ${label}` : ''}
      </Text>
    </View>
  )
}

/** A plain grey pill for a fact ("max 91 kg") */
export const Tag = ({ children }: { children: ReactNode }) => (
  <View className="rounded-full bg-dark-700 px-2 py-[1px]">
    <Text className="text-[11px] text-dark-300">{children}</Text>
  </View>
)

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
