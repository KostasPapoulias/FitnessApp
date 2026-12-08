import { forwardRef, useState } from 'react'
import { Text, TextInput, TextInputInstance, TextInputProps, View } from 'react-native'
import { useThemeColors } from '../theme/useThemeColors'

/**
 * Label + input in the web form style. Focus is tracked by hand because
 * React Native has no CSS :focus (the web used focus:border-brand-teal).
 */
export const TextField = forwardRef<TextInputInstance, TextInputProps & { label: string; hint?: string }>(
  function TextField({ label, hint, onFocus, onBlur, ...props }, ref) {
    const [focused, setFocused] = useState(false)
    const colors = useThemeColors()
    return (
      <View>
        <Text className="mb-2 text-sm text-dark-300">{label}</Text>
        <TextInput
          ref={ref}
          // placeholder colour is a prop in RN, not a class
          placeholderTextColor={colors.neutral[400]}
          className={`rounded-btn border bg-dark-800 px-4 py-3 text-base text-dark-100 ${focused ? 'border-brand-teal' : 'border-dark-600'}`}
          onFocus={(e) => { setFocused(true); onFocus?.(e) }}
          onBlur={(e) => { setFocused(false); onBlur?.(e) }}
          {...props}
        />
        {hint ? <Text className="mt-1.5 text-xs text-dark-400">{hint}</Text> : null}
      </View>
    )
  }
)
