const plugin = require('tailwindcss/plugin')
const { palette } = require('./src/theme/palette')

/**
 * Design tokens, carried over from frontend/tailwind.config.js so ported
 * screens can keep their className strings (bg-dark-900, text-brand-teal, ...).
 * fontFamily is dropped: React Native uses the system font (SF Pro on iOS) by default.
 *
 * Light / dark: the themed colours are CSS variables. `bg-dark-900` compiles to
 * "rgb(var(--dark-900))", and the variable has one value for light and one for
 * dark (the plugin below writes them from src/theme/palette.js). NativeWind
 * picks the set that matches the current colour scheme, so no screen needs
 * `dark:` variants.
 *
 * @type {import('tailwindcss').Config}
 */

/** "#1A1A1A" → "26 26 26": the format that lets opacity modifiers (bg-brand-teal/10) work */
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ')
/** A colour that reads its value from a CSS variable */
const themed = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** The CSS variables for one theme */
const variables = ({ neutral, teal }) => ({
  ...Object.fromEntries(Object.entries(neutral).map(([step, hex]) => [`--dark-${step}`, channels(hex)])),
  '--brand-teal': channels(teal),
})

module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          teal: themed('brand-teal'),
          // Status colours: the same in both themes
          red: '#EF4444',
          yellow: '#FACC15',
          green: '#4ADE80',
          orange: '#F97316',
          purple: '#A78BFA',
        },
        dark: Object.fromEntries(Object.keys(palette.dark.neutral).map((step) => [step, themed(`dark-${step}`)])),
      },
      borderRadius: {
        card: '14px',
        btn: '12px',
        badge: '8px',
      },
    },
  },
  plugins: [
    // :root = light values; the media query = dark values
    plugin(({ addBase }) =>
      addBase({
        ':root': variables(palette.light),
        '@media (prefers-color-scheme: dark)': { ':root': variables(palette.dark) },
      })
    ),
  ],
};
