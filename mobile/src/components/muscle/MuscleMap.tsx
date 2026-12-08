import { memo, useMemo } from 'react'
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
}: {
  side: BodySide
  gender?: string | null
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
  const colorByName = useMemo(
    () => new Map(muscles.map((m) => [m.muscleName, fatigue[fatigueBand(m.fatigueLevel)]])),
    [muscles, fatigue]
  )

  return (
    <Svg width={drawnHeight * bodyAspect(side, gender)} height={drawnHeight} viewBox={drawing.viewBox}>
      {/* The files were traced upside down; this transform flips them back */}
      <G transform={drawing.transform}>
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
              onPress={hasData ? () => selectMuscle(muscleName) : undefined}
            >
              {paths.map((d, i) => (
                <Path key={i} d={d} />
              ))}
            </G>
          )
        })}
      </G>
    </Svg>
  )
})
