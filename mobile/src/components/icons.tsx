import { cssInterop } from 'nativewind'
import { ReactNode } from 'react'
import Svg, { Circle, Path, Polyline, Rect } from 'react-native-svg'

/**
 * The app's hand-drawn icon set: 24×24, no fill, 1.8 stroke, round caps.
 * Ported from frontend/src/components/icons.tsx almost line for line:
 * <svg>/<path>/<circle> became react-native-svg's <Svg>/<Path>/<Circle>.
 *
 * Usage is the same as on the web:  <HistoryListIcon className="h-4 w-4 text-brand-teal" />
 *
 * How className works here: on the web the size comes from CSS and the colour
 * from `currentColor`, which inherits the text colour. Phones have no CSS and
 * no inheritance, and <Svg> wants plain props (width, height, color).
 * cssInterop (below) tells NativeWind to turn the className's width, height
 * and color into those props. The shapes paint in "currentColor", which
 * react-native-svg reads from the `color` prop. So `text-brand-teal` colours
 * the icon, and themed colours (text-dark-300, ...) follow light/dark.
 */
cssInterop(Svg, {
  className: {
    target: 'style',
    nativeStyleToProp: { width: true, height: true, color: true },
  },
})

interface IconProps {
  className?: string
}

/** The shared frame of every outline icon */
const Icon = ({ className = 'h-5 w-5', children }: IconProps & { children: ReactNode }) => (
  <Svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </Svg>
)

export const TrendingUpIcon = (props: IconProps) => (
  <Icon {...props}>
    <Polyline points="3 17 9 11 13 15 21 7" />
    <Polyline points="15 7 21 7 21 13" />
  </Icon>
)

export const HistoryListIcon = (props: IconProps) => (
  <Icon {...props}>
    <Rect x="8" y="2" width="8" height="4" rx="1" />
    <Path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <Path d="M9 12h6M9 16h4" />
  </Icon>
)

export const UserIcon = (props: IconProps) => (
  <Icon {...props}>
    <Circle cx="12" cy="8" r="4" />
    <Path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
  </Icon>
)

/**
 * A dumbbell, drawn end-on: outer plates, inner collars, and the grip bar
 * between them. Drawn once here and imported by the nav's centre button — it
 * used to carry a "matches the bottom nav" note while BottomNav kept its own
 * private copy, and the two silently drifted apart.
 *
 * The grip is the whole point. Without it the two plate stacks read as a pause
 * glyph — a pair of vertical bars — which is exactly what the old icon did on
 * the nav's centre button. Plates run taller than the collars so the silhouette
 * still reads as a dumbbell at 20px, where the 1.8 stroke is only ~1.5 device
 * pixels and fine detail closes up.
 */
export const DumbbellIcon = (props: IconProps) => (
  <Icon {...props}>
    {/* outer plates */}
    <Path d="M4 7v10M20 7v10" />
    {/* collars, shorter so the plates stay the silhouette */}
    <Path d="M8 9.5v5M16 9.5v5" />
    {/* the grip — what makes it a dumbbell and not two bars */}
    <Path d="M8 12h8" />
  </Icon>
)

/**
 * Training setup: the gear you have and the injuries to train around.
 *
 * Faders rather than a dumbbell — the row opens a screen where you *configure*
 * your equipment, and a dumbbell there both said "do a workout" and collided
 * with the CrossFit-box option inside that very screen. The two handles sit at
 * different positions, which is what makes a fader row legible instead of a
 * grid, and they are drawn with the same short vertical stroke as the dumbbell's
 * plates so the two icons read as a family.
 */
export const TrainingSetupIcon = (props: IconProps) => (
  <Icon {...props}>
    {/* the two tracks */}
    <Path d="M4 8.5h16M4 15.5h16" />
    {/* handles, offset from each other and centred on their track */}
    <Path d="M9.5 5.5v6M15 12.5v6" />
  </Icon>
)

export const MoonIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </Icon>
)

/** Nutrition: a bowl with a leaf. */
export const NutritionIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M3 12h18a9 9 0 0 1-18 0z" />
    <Path d="M12 9c0-2.5 2-4.5 4.5-4.5C16.5 7 14.5 9 12 9z" />
  </Icon>
)

export const RulerIcon = (props: IconProps) => (
  <Icon {...props}>
    <Rect x="2" y="8" width="20" height="8" rx="1.5" />
    <Path d="M6 8v3M10 8v4M14 8v3M18 8v4" />
  </Icon>
)

export const GlobeIcon = (props: IconProps) => (
  <Icon {...props}>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M3 12h18" />
    <Path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" />
  </Icon>
)

export const BellIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <Path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </Icon>
)

export const LockIcon = (props: IconProps) => (
  <Icon {...props}>
    <Rect x="3.5" y="11" width="17" height="10" rx="2" />
    <Path d="M7.5 11V7a4.5 4.5 0 0 1 9 0v4" />
  </Icon>
)

/** Download / export. */
export const DownloadIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 3v12" />
    <Polyline points="7 10 12 15 17 10" />
    <Path d="M5 20h14" />
  </Icon>
)

export const TrashIcon = (props: IconProps) => (
  <Icon {...props}>
    <Polyline points="3 6 5 6 21 6" />
    <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </Icon>
)

export const AlertTriangleIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M10.3 3.9 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <Path d="M12 9v4" />
    <Path d="M12 17h.01" />
  </Icon>
)

export const MicIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" />
    <Path d="M5 11a7 7 0 0 0 14 0" />
    <Path d="M12 18v3" />
  </Icon>
)

/** Microphone with a line through it. */
export const MicOffIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M9 9v3a3 3 0 0 0 5.1 2.1M15 12V6a3 3 0 0 0-5.9-.8" />
    <Path d="M5 11a7 7 0 0 0 10.3 6.2M19 11a7 7 0 0 1-.6 2.8" />
    <Path d="M12 18v3" />
    <Path d="M3 3l18 18" />
  </Icon>
)

export const FlagIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M5 21V4" />
    <Path d="M5 4h12l-2.5 4L17 12H5" />
  </Icon>
)

export const ListIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M8 6h13M8 12h13M8 18h13" />
    <Path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
  </Icon>
)

export const NoteIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 5a2 2 0 0 1 2-2h8l6 6v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <Path d="M14 3v6h6" />
    <Path d="M8 13h7M8 17h5" />
  </Icon>
)

export const PencilIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" />
    <Path d="M13.5 6.5l4 4" />
  </Icon>
)

export const VibrateIcon = (props: IconProps) => (
  <Icon {...props}>
    <Rect x="8" y="3" width="8" height="18" rx="1.5" />
    <Path d="M4 8v8M20 8v8" />
  </Icon>
)

export const SpeakerIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 9v6h4l5 4V5L8 9H4z" />
    <Path d="M17 8a5 5 0 0 1 0 8" />
  </Icon>
)

/** The AI mark — four-pointed so it never reads as a favourite star. */
export const SparkleIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 3c.6 4.2 1.8 5.4 6 6-4.2.6-5.4 1.8-6 6-.6-4.2-1.8-5.4-6-6 4.2-.6 5.4-1.8 6-6z" />
  </Icon>
)

export const CameraIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <Circle cx="12" cy="13" r="3.5" />
  </Icon>
)

export const TargetIcon = (props: IconProps) => (
  <Icon {...props}>
    <Circle cx="12" cy="12" r="8" />
    <Circle cx="12" cy="12" r="4" />
    <Circle cx="12" cy="12" r="0.5" />
  </Icon>
)

export const SearchIcon = (props: IconProps) => (
  <Icon {...props}>
    <Circle cx="11" cy="11" r="7" />
    <Path d="m16.2 16.2 4.3 4.3" />
  </Icon>
)

export const LightbulbIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M9 18h6" />
    <Path d="M10 21h4" />
    <Path d="M12 3a6 6 0 0 1 3.6 10.8c-.6.5-.9 1.1-1 1.7l-.1.5h-5l-.1-.5c-.1-.6-.4-1.2-1-1.7A6 6 0 0 1 12 3z" />
  </Icon>
)

export const WifiOffIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M3 3l18 18" />
    <Path d="M12 18h.01" />
    <Path d="M8.5 14.5a5 5 0 0 1 6 0" />
    <Path d="M5 11a10 10 0 0 1 3.5-2.3M19 11a10 10 0 0 0-8.6-2.8" />
  </Icon>
)

export const TrophyIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M7 4h10v6a5 5 0 0 1-10 0z" />
    <Path d="M7 6H4.5A2.5 2.5 0 0 0 7 9M17 6h2.5A2.5 2.5 0 0 1 17 9" />
    <Path d="M12 15v3" />
    <Path d="M8.5 21h7l-1-3h-5z" />
  </Icon>
)

/** Enlarge: two corner arrows pointing out (open a chart full screen) */
export const ExpandIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
  </Icon>
)

export const BarChartIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
  </Icon>
)

/** A modality's mark, used everywhere a session type is shown. */
export const ModalityIcon = (
  { modality, className = 'w-5 h-5' }: IconProps & { modality: string }
) => {
  switch (modality) {
    case 'Calisthenics':
      return (
        <Icon className={className}>
          <Circle cx="12" cy="5" r="2" />
          <Path d="M12 7v6M6 10h12M12 13l-4 6M12 13l4 6" />
        </Icon>
      )
    case 'Cardio':
      return (
        <Icon className={className}>
          <Path d="M3 12h4l2-6 3.5 12L15 9l2 3h4" />
        </Icon>
      )
    case 'Mobility':
      return (
        <Icon className={className}>
          <Circle cx="12" cy="4" r="2" />
          <Path d="M12 6v5M12 11l-6 3M12 11l6 3M6 14l1 6M18 14l-1 6" />
        </Icon>
      )
    case 'WOD':
      return (
        <Icon className={className}>
          <Path d="M13 2L5 13h6l-1 9 9-12h-6l1-8z" />
        </Icon>
      )
    case 'Weightlifting':
      // A lifter holding the bar overhead
      return (
        <Icon className={className}>
          <Path d="M3 4h18M5 2.5v3M19 2.5v3" />
          <Circle cx="12" cy="9" r="1.6" />
          <Path d="M8 4l3 4M16 4l-3 4M12 10.6v4.4M12 15l-4 6M12 15l4 6" />
        </Icon>
      )
    default:
      return <DumbbellIcon className={className} />
  }
}

export const CalendarIcon = (props: IconProps) => (
  <Icon {...props}>
    <Rect x="3" y="5" width="18" height="16" rx="2" />
    <Path d="M16 3v4M8 3v4M3 10h18" />
  </Icon>
)

export const FlameIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 3c3 3.5 4.5 6 4.5 8.5a4.5 4.5 0 0 1-9 0c0-1.2.4-2.3 1.2-3.4.6 1 1.3 1.6 2 1.9-.3-2.4.2-4.7 1.3-7z" />
    <Path d="M12 21a6 6 0 0 0 6-6" />
  </Icon>
)

export const ZapIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M13 2L5 13h6l-1 9 9-12h-6l1-8z" />
  </Icon>
)

export const MessageIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </Icon>
)

/** A paper plane: send a message (the web drew it inline in AIChat) */
export const SendIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M22 2 11 13" />
    <Path d="M22 2 15 22l-4-9-9-4 20-7z" />
  </Icon>
)

export const PlusIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 5v14M5 12h14" />
  </Icon>
)

export const SmartphoneIcon = (props: IconProps) => (
  <Icon {...props}>
    <Rect x="6" y="2" width="12" height="20" rx="2.5" />
    <Path d="M11 18h2" />
  </Icon>
)

export const ScaleIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 4v16" />
    <Path d="M6 20h12" />
    <Path d="M4 9h16" />
    <Path d="M7 9l-3 6a3 3 0 0 0 6 0zM17 9l-3 6a3 3 0 0 0 6 0z" />
  </Icon>
)

export const CakeIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 21h16v-6a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3z" />
    <Path d="M4 17h16" />
    <Path d="M12 12V8M9 12V9M15 12V9" />
    <Path d="M12 5.5V4M9 6V5M15 6V5" />
  </Icon>
)

export const KeyIcon = (props: IconProps) => (
  <Icon {...props}>
    <Circle cx="8" cy="15" r="4" />
    <Path d="M10.8 12.2 20 3" />
    <Path d="M17 6l2.5 2.5M15 8l2 2" />
  </Icon>
)

export const SignOutIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
    <Path d="M15 17l5-5-5-5" />
    <Path d="M20 12H9" />
  </Icon>
)

export const BuildingIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17" />
    <Path d="M15 9h4a1 1 0 0 1 1 1v11" />
    <Path d="M7 7h2M7 11h2M7 15h2M11 7h1M11 11h1M11 15h1M17 13h1M17 17h1" />
    <Path d="M3 21h18" />
  </Icon>
)

export const HouseIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M3 10.5 12 3l9 7.5" />
    <Path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
    <Path d="M10 21v-6h4v6" />
  </Icon>
)

export const TreeIcon = (props: IconProps) => (
  <Icon {...props}>
    <Path d="M12 3 7 11h3l-3 5h10l-3-5h3z" />
    <Path d="M12 16v5" />
  </Icon>
)

/** Filled star for a personal best. */
export const StarFilledIcon = ({ className = 'w-4 h-4' }: IconProps) => (
  <Svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <Path d="M12 3.4l2.6 5.3 5.8.85-4.2 4.1 1 5.75L12 16.7l-5.2 2.7 1-5.75-4.2-4.1 5.8-.85z" />
  </Svg>
)

/** "›" for rows that open another screen (mobile only; the web drew it inline) */
export const ChevronRightIcon = (props: IconProps) => (
  <Icon {...props}>
    <Polyline points="9 18 15 12 9 6" />
  </Icon>
)

/** "‹": step back (the mirror of ChevronRightIcon) */
export const ChevronLeftIcon = (props: IconProps) => (
  <Icon {...props}>
    <Polyline points="15 18 9 12 15 6" />
  </Icon>
)
