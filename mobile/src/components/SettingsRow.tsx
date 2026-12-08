import { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ChevronRightIcon } from './icons'

/**
 * One row of a settings card, ported from the web Profile's SettingsRow:
 * icon, label (+ optional sublabel), and on the right either a control or a
 * "›" when the row opens something.
 *
 * Mobile addition: `children` sit under the label, full width, for controls
 * too wide for the right side (the theme and sex pickers).
 *
 * Without onPress it renders a plain View, so a row holding its own buttons
 * doesn't swallow their taps or flash when touched.
 */
export function SettingsRow({
  icon,
  label,
  sublabel,
  right,
  onPress,
  children,
}: {
  icon: ReactNode
  label: string
  sublabel?: string
  right?: ReactNode
  onPress?: () => void
  children?: ReactNode
}) {
  const content = (
    <>
      <View className="flex-row items-center gap-3">
        <View className="w-5 items-center">{icon}</View>
        <View className="flex-1">
          <Text className="text-sm font-medium text-dark-100">{label}</Text>
          {sublabel ? <Text className="mt-0.5 text-xs text-dark-400">{sublabel}</Text> : null}
        </View>
        {right ?? (onPress ? <ChevronRightIcon className="h-3.5 w-3.5 text-dark-400" /> : null)}
      </View>
      {children ? <View className="mt-3">{children}</View> : null}
    </>
  )

  return onPress ? (
    <Pressable onPress={onPress} className="px-4 py-3 active:bg-dark-700">
      {content}
    </Pressable>
  ) : (
    <View className="px-4 py-3">{content}</View>
  )
}

/** A card of rows with a small heading, like the web's Profile sections */
export function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="mt-4 overflow-hidden rounded-card border border-dark-600 bg-dark-800">
      <Text className="border-b border-dark-600 px-4 py-1.5 text-xs uppercase tracking-wider text-dark-300">
        {title}
      </Text>
      {children}
    </View>
  )
}

/** The thin line between rows */
export function RowDivider() {
  return <View className="mx-4 h-px bg-dark-600" />
}
