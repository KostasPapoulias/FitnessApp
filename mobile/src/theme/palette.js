/**
 * Every colour that changes with the theme, light and dark. The ONE place to
 * edit them.
 *
 * Plain JavaScript (CommonJS) so both sides can read it:
 * - tailwind.config.js turns the `neutral` scale and `teal` into CSS variables,
 *   so classes like `bg-dark-900` or `text-brand-teal` switch with the theme.
 * - src/theme/useThemeColors.ts hands the same values to code that takes a
 *   colour prop instead of a className (tab bar, headers, SVG, spinners).
 *
 * The neutral scale keeps the web's `dark-*` names, so screens ported from the
 * web keep their className strings. The names are roles, not shades:
 * dark-900 is the page background in both themes (near-black in dark,
 * near-white in light) and dark-100 is the main text colour.
 */
const palette = {
  dark: {
    neutral: {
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
    teal: '#00D4AA',
    // Body map: recovered is calm and muted, warnings get brighter with fatigue
    fatigue: { recovered: '#0F7A66', moderate: '#F5A524', high: '#F0524F' },
    // silhouette: fills the gaps between muscles. On dark the gaps already
    // blend into the page, so it is the page colour (no visible change)
    body: { outline: '#3A3A3A', noData: '#2A2A2A', silhouette: '#111111' },
    // Weightlifting: how a lift felt (chips, chart dots), easy to max
    feel: { easy: '#0F7A66', good: '#00D4AA', solid: '#B8D45A', hard: '#F5A524', max: '#F0524F' },
    // Text on a filled feel chip
    feelText: { easy: '#FFFFFF', good: '#111111', solid: '#111111', hard: '#111111', max: '#111111' },
    // Reps by intensity: <70%, 70–79, 80–89, 90%+ (light to strong)
    intensity: ['#1C3F38', '#1F6E5E', '#21A386', '#00D4AA'],
    miss: '#F0524F',
    // A personal best on the lift charts (a ring around the set)
    pr: '#FACC15', // the same yellow as brand-yellow (the PR card after saving)
  },
  light: {
    neutral: {
      900: '#F2F2F5',
      800: '#FFFFFF',
      700: '#F4F4F7',
      600: '#E3E3E8',
      500: '#D1D1D8',
      400: '#8E8E93',
      300: '#636366',
      200: '#48484A',
      100: '#111111',
    },
    // Darker than in dark mode: #00D4AA is too faint as text on white
    teal: '#00A383',
    // Same idea on white, but everything a step deeper: pale fills on a pale
    // page made the body look empty. A cool slate silhouette gives it weight,
    // and the teal is richer so recovered muscles read as colour, not grey.
    fatigue: { recovered: '#1FA387', moderate: '#F59E0B', high: '#E5484D' },
    // silhouette: the pale page showed through the gaps between muscles and
    // made the body look hollow; this fills them so it reads as one solid figure
    body: { outline: '#9AA1AC', noData: '#D4D8DE', silhouette: '#B7BDC7' },
    feel: { easy: '#0F7A66', good: '#00D4AA', solid: '#B8D45A', hard: '#F5A524', max: '#F0524F' },
    feelText: { easy: '#FFFFFF', good: '#111111', solid: '#111111', hard: '#111111', max: '#111111' },
    intensity: ['#BFEDE2', '#6FD0B8', '#00A383', '#005C4A'],
    miss: '#C93A37',
    pr: '#B7791F',
  },
}

module.exports = { palette }
