import { memo, useEffect, useMemo } from 'react'
import Animated, {
  cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated'
import Svg, { G, Path } from 'react-native-svg'
import { fatigueBand } from '../../lib/fatigueColors'
import { useFatigueStore } from '../../store/useFatigueStore'
import { useThemeColors } from '../../theme/useThemeColors'
import { BODY_PATHS } from './bodyPaths'

/**
 * The body, each muscle filled with its fatigue colour; tapping one selects it.
 *
 * Web vs React Native:
 * - Web: inject the SVG text (dangerouslySetInnerHTML), then querySelector
 *   each muscle group to set its fill and catch clicks.
 * - Here there is no DOM. react-native-svg draws real components (<Svg>,
 *   <G>, <Path>), so each muscle group is a <G> with a `fill` prop that
 *   follows the store, and an `onPress` of its own. Its paths inherit the fill.
 *   The path data comes from scripts/build-body-paths.mjs.
 */

/** SVG group id → muscle name in the database */
const MUSCLE_ID_MAP: Record<string, string> = {
  Traps: 'Traps',
  Shoulders: 'Shoulders',
  Chest: 'Chest',
  Biceps: 'Biceps',
  Abs: 'Abs',
  Forearms: 'Forearms',
  Quads: 'Quadriceps',
  Calves: 'Calves',
  Triceps: 'Triceps',
  Lats: 'Lats',
  Glutes: 'Glutes',
  Hamstrings: 'Hamstrings',
}

/**
 * How far (screen pixels) the silhouette layer reaches past each shape. The
 * drawings have small gaps between muscles; a thick stroke in the body colour
 * behind them closes those gaps into one solid figure. 0 turns it off.
 */
const SILHOUETTE_WIDTH = 1.5

/**
 * How many on-screen pixels one unit of a drawing's path data covers.
 * Path coordinates go through the drawing's own transform (scale 0.1 in these
 * files) and then the viewBox → screen scaling, and both differ between the
 * male and female files. A stroke width is in path units, so it is divided by
 * this to come out in real pixels on every drawing.
 */
const pixelsPerPathUnit = (drawing: { viewBox: string; transform: string }, drawnHeight: number) => {
  const viewBoxHeight = Number(drawing.viewBox.split(' ')[3])
  const scale = Math.abs(Number(drawing.transform.match(/scale\(([^,)\s]+)/)?.[1] ?? 1))
  return (drawnHeight / viewBoxHeight) * scale
}

/**
 * The female drawing is slimmer than the male one, so at the same height she
 * looks smaller. She is drawn this much taller to even them out. Tune here.
 */
const FEMALE_SCALE = 1.01

export type BodySide = 'front' | 'back'

export const isFemale = (gender?: string | null) => gender?.toLowerCase().trim() === 'female'

/** Width ÷ height of the drawing, so callers can size it without distortion. */
export const bodyAspect = (side: BodySide, gender?: string | null) => {
  const [, , w, h] = BODY_PATHS[isFemale(gender) ? 'female' : 'male'][side].viewBox.split(' ').map(Number)
  return w / h
}

/**
 * memo: Home re-renders on every store change (loading flags, the popup), but
 * the ~90 paths only need redrawing when side, gender, size or colours change.
 */
export const MuscleMap = memo(function MuscleMap({
  side,
  gender,
  height,
  loading = false,
  levels,
}: {
  side: BodySide
  gender?: string | null
  /**
   * Fatigue (0–100) by muscle name, to draw instead of today's: a past day's
   * snapshot (Calendar). Muscles aren't tappable then.
   */
  levels?: Record<string, number>
  /** No fatigue data yet: the grey body pulses */
  loading?: boolean
  /** Height of the male figure; the female one is drawn FEMALE_SCALE taller */
  height: number
}) {
  const muscles = useFatigueStore((s) => s.muscles)
  const selectMuscle = useFatigueStore((s) => s.selectMuscle)
  // Fatigue colours, the outline and the no-data grey all depend on the theme
  const { fatigue, body } = useThemeColors()
  const drawing = BODY_PATHS[isFemale(gender) ? 'female' : 'male'][side]
  const drawnHeight = isFemale(gender) ? height * FEMALE_SCALE : height

  // Colour from the app's palette (theme/palette.js), not the server's `color`
  // Loading pulse: opacity 1 → 0.45 → 1 … on the UI thread (Reanimated)
  const opacity = useSharedValue(1)
  useEffect(() => {
    if (loading) {
      opacity.set(withRepeat(withTiming(0.45, { duration: 700 }), -1, true))
    } else {
      cancelAnimation(opacity)
      opacity.set(withTiming(1, { duration: 200 }))
    }
  }, [loading, opacity])
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }))

  const colorByName = useMemo(
    () =>
      levels
        ? new Map(Object.entries(levels).map(([name, level]) => [name, fatigue[fatigueBand(level)]]))
        : new Map(muscles.map((m) => [m.muscleName, fatigue[fatigueBand(m.fatigueLevel)]])),
    [levels, muscles, fatigue]
  )

  return (
    <Animated.View style={pulse}>
      <Svg width={drawnHeight * bodyAspect(side, gender)} height={drawnHeight} viewBox={drawing.viewBox}>
        {/* The files were traced upside down; this transform flips them back */}
        <G transform={drawing.transform}>
          {/* Layer 1, behind: every shape filled AND thickly stroked in the
              silhouette colour, which closes the gaps between muscles */}
          <G
            fill={body.silhouette}
            stroke={body.silhouette}
            strokeWidth={SILHOUETTE_WIDTH / pixelsPerPathUnit(drawing, drawnHeight)}
            strokeLinejoin="round"
          >
            {[...drawing.outline, ...Object.values(drawing.groups).flat()].map((d, i) => (
              <Path key={i} d={d} />
            ))}
          </G>

          {/* Layer 2, on top: the real shapes, no stroke */}
          {drawing.outline.map((d, i) => (
            <Path key={i} d={d} fill={body.outline} />
          ))}
          {Object.entries(drawing.groups).map(([groupId, paths]) => {
            const muscleName = MUSCLE_ID_MAP[groupId]
            const hasData = colorByName.has(muscleName)
            return (
              <G
                key={groupId}
                fill={colorByName.get(muscleName) ?? body.noData}
                // Only muscles the API knows about can be opened
                onPress={hasData && !levels ? () => selectMuscle(muscleName) : undefined}
              >
                {paths.map((d, i) => (
                  <Path key={i} d={d} />
                ))}
              </G>
            )
          })}
        </G>
      </Svg>
    </Animated.View>
  )
})
