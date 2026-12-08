import { Pressable, Text } from 'react-native'

const SIZES = {
  sm: { box: 'h-[30px] w-[30px] rounded-[9px]', text: 'text-lg' },
  lg: { box: 'h-11 w-11 rounded-btn', text: 'text-2xl' },
}

/** The square −/+ button next to every number in the workout screens. */
export function StepButton({
  label, onPress, disabled = false, size = 'sm', accessibilityLabel,
}: {
  /** "−" or "+" */
  label: string
  onPress: () => void
  disabled?: boolean
  size?: keyof typeof SIZES
  accessibilityLabel?: string
}) {
  const s = SIZES[size]
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      // A bigger touch target than the drawn box, for sweaty thumbs
      hitSlop={6}
      className={`items-center justify-center border border-dark-600 bg-dark-700 active:opacity-60 ${s.box} ${disabled ? 'opacity-30' : ''}`}
    >
      <Text className={`font-bold text-dark-100 ${s.text}`}>{label}</Text>
    </Pressable>
  )
}
