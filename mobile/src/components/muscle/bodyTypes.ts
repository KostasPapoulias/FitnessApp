/** One body drawing, as produced by scripts/build-body-paths.mjs. */
export interface BodyDrawing {
  /** The SVG's viewBox, e.g. "0 0 648 1280" */
  viewBox: string
  /** The drawing's outer transform (the files were traced upside down) */
  transform: string
  /** Paths that aren't a muscle: head, hands, feet */
  outline: string[]
  /** Muscle group id (as in the SVG, e.g. "Quads") -> its paths */
  groups: Record<string, string[]>
}
