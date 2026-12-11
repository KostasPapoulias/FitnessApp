import { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'

/**
 * Small pieces shared by the Profile screens, ported from the web Profile's
 * local components (StatCard, ChipRow, SegmentedControl).
 */

/** A number over a label, in a tinted tile. `tone` is a text colour class. */
export function StatCard({ value, label, tone = 'text-dark-100' }: { value: string; label: string; tone?: string }) {
  return (
    <View className="flex-1 items-center rounded-xl bg-dark-700 px-1 py-3">
      <Text numberOfLines={1} adjustsFontSizeToFit className={`text-xl font-bold ${tone}`} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text numberOfLines={2} className="mt-1 text-center text-[10px] text-dark-400">{label}</Text>
    </View>
  )
}

/** A card with a small uppercase heading and an optional action on the right */
export function Card({ title, action, children, padded = true }: {
  title?: string
  action?: ReactNode
  children: ReactNode
  padded?: boolean
}) {
  return (
    <View className="mt-3 overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      {title ? (
        <View className={`flex-row items-center justify-between ${padded ? 'px-3 pt-3' : 'px-4 pt-3'}`}>
          <Text className="text-xs uppercase tracking-wider text-dark-300">{title}</Text>
          {action}
        </View>
      ) : null}
      <View className={padded ? 'p-3' : ''}>{children}</View>
    </View>
  )
}

/**
 * One choice of several, as chips. `columns={2}` lays them out two per row
 * (long labels); otherwise they share one row. Tapping the chosen one again
 * keeps it (a required field); pass `clearable` to let it unset.
 */
export function ChipRow<T extends string>({ options, value, onChange, columns, clearable }: {
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (v: T | null) => void
  columns?: 2
  clearable?: boolean
}) {
  return (
    <View className={columns === 2 ? 'flex-row flex-wrap gap-2' : 'flex-row gap-2'}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(on && clearable ? null : o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={columns === 2 ? { width: '48.5%' } : { flex: 1 }}
            className={`min-h-[44px] items-center justify-center rounded-btn border px-2 py-2.5 ${on ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-700'}`}
          >
            <Text className={`text-center text-sm font-semibold ${on ? 'text-brand-teal' : 'text-dark-300'}`}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A compact two- or three-way switch for a settings row (units, language) */
export function PillSwitch<T extends string>({ options, value, onChange, label }: {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row rounded-full border border-dark-600 bg-dark-700 p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => !on && onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            className={`rounded-full px-3 py-1 ${on ? 'bg-brand-teal' : ''}`}
          >
            <Text className={`text-xs font-semibold ${on ? 'text-black' : 'text-dark-300'}`}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A field's label, with the greyed "(optional)" after it */
export function FieldLabel({ children, optional }: { children: ReactNode; optional?: string }) {
  return (
    <Text className="mb-1.5 text-xs text-dark-300">
      {children}
      {optional ? <Text className="text-dark-400"> {optional}</Text> : null}
    </Text>
  )
}
