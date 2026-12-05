/**
 * Design tokens, carried over from frontend/tailwind.config.js so ported
 * screens can keep their className strings (bg-dark-900, text-brand-teal, ...).
 * fontFamily is dropped: React Native uses the system font (SF Pro on iOS) by default.
 *
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          teal: '#00D4AA',
          red: '#EF4444',
          yellow: '#FACC15',
          green: '#4ADE80',
          orange: '#F97316',
          purple: '#A78BFA',
        },
        dark: {
          900: '#111111', // page background
          800: '#1A1A1A', // card background
          700: '#1E1E1E', // input background
          600: '#2A2A2A', // border default
          500: '#333333', // border emphasis
          400: '#555555', // text muted
          300: '#888888', // text secondary
          200: '#AAAAAA', // text tertiary
          100: '#FFFFFF', // text primary
        },
      },
      borderRadius: {
        card: '14px',
        btn: '12px',
        badge: '8px',
      },
    },
  },
  plugins: [],
};
