import { useColorScheme } from 'nativewind'
import { palette } from './palette'

export type ThemeColors = (typeof palette)['dark']

/**
 * The current theme's colours as plain values, for props that take a colour
 * rather than a className: tab bar, header, RefreshControl, ActivityIndicator,
 * placeholderTextColor, SVG fills.
 *
 * Re-renders the caller when the theme changes. Everything styled with
 * className switches by itself (see tailwind.config.js), so only these props
 * need the hook.
 */
export function useThemeColors(): ThemeColors {
  const { colorScheme } = useColorScheme()
  return palette[colorScheme === 'light' ? 'light' : 'dark']
}
