import { ActivityIndicator, Pressable, Text } from 'react-native'
import { useThemeColors } from '../theme/useThemeColors'

type Variant = 'primary' | 'secondary'

const STYLES: Record<Variant, { box: string; text: string }> = {
  primary: { box: 'bg-brand-teal', text: 'text-black' },
  secondary: { box: 'bg-dark-800 border border-dark-600', text: 'text-dark-100' },
}

/** The app's main button. `active:` is NativeWind's pressed state (web's :active). */
export function Button({
  label, onPress, loading = false, disabled = false, variant = 'primary',
}: {
  label: string
  onPress: () => void
  loading?: boolean
  disabled?: boolean
  variant?: Variant
}) {
  const s = STYLES[variant]
  const colors = useThemeColors()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`w-full items-center rounded-btn py-4 active:opacity-80 ${s.box} ${disabled || loading ? 'opacity-50' : ''}`}
    >
      {loading
        ? <ActivityIndicator color={variant === 'primary' ? '#000' : colors.neutral[100]} />
        : <Text className={`text-base font-bold ${s.text}`}>{label}</Text>}
    </Pressable>
  )
}
