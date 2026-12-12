/**
 * Loading a barbell the way a meet does: competition plates in IWF colours,
 * heaviest inside, a pair at a time, collars last. Pure, testable in Node.
 *
 * Every plate is loaded in pairs, so a total is always
 *   bar + 2 × collar + 2 × (the plates on one side)
 * and with 0.5 kg the lightest plate, any whole-kilo total from the empty bar
 * up can be loaded exactly.
 *
 * Sizes are close to competition bumpers but approximate: they only decide
 * how a plate is drawn and when the sleeve is full.
 */

export interface Plate {
  kg: number
  /** IWF colour: red 25 / 2.5, blue 20 / 2, yellow 15 / 1.5, green 10 / 1, white 5 / 0.5 */
  color: string
  /** Width along the sleeve, mm */
  thickness: number
  /** Diameter as a share of a full-size 450 mm plate (10–25 kg are full size) */
  size: number
}

/** Heaviest first: the order they go on the bar, and the order of the picker */
export const PLATES: Plate[] = [
  { kg: 25, color: '#D32F2F', thickness: 50, size: 1 },
  { kg: 20, color: '#1E5FD0', thickness: 43, size: 1 },
  { kg: 15, color: '#F2C230', thickness: 36, size: 1 },
  { kg: 10, color: '#1E8A47', thickness: 28, size: 1 },
  { kg: 5, color: '#EDEDED', thickness: 24, size: 0.62 },
  { kg: 2.5, color: '#D32F2F', thickness: 18, size: 0.5 },
  { kg: 2, color: '#1E5FD0', thickness: 16, size: 0.46 },
  { kg: 1.5, color: '#F2C230', thickness: 14, size: 0.42 },
  { kg: 1, color: '#1E8A47', thickness: 12, size: 0.38 },
  { kg: 0.5, color: '#EDEDED', thickness: 10, size: 0.33 },
]

export const plate = (kg: number): Plate => PLATES.find((p) => p.kg === kg) ?? PLATES[PLATES.length - 1]

/** Men's bar 20 kg, women's 15 kg */
export type BarKg = 20 | 15
export const BARS: BarKg[] = [20, 15]

/** One competition collar */
export const COLLAR_KG = 2.5
export const COLLAR_MM = 30
/** The loadable length of a sleeve, mm */
export const SLEEVE_MM = 415

export interface Loadout {
  bar: BarKg
  collars: boolean
}

/** The empty bar, with its collars on */
export const emptyBar = ({ bar, collars }: Loadout) => bar + (collars ? 2 * COLLAR_KG : 0)

/** Kilos on one side */
export const perSide = (side: number[]) => side.reduce((sum, kg) => sum + kg, 0)

/** What the bar weighs, loaded */
export const loadedTotal = (side: number[], loadout: Loadout) => emptyBar(loadout) + 2 * perSide(side)

/** Millimetres of sleeve the plates (and collar) take up */
export const sleeveUsed = (side: number[], collars: boolean) =>
  side.reduce((mm, kg) => mm + plate(kg).thickness, 0) + (collars ? COLLAR_MM : 0)

/** Would one more of this plate still fit on the sleeve? */
export const fits = (side: number[], kg: number, collars: boolean) =>
  sleeveUsed(side, collars) + plate(kg).thickness <= SLEEVE_MM

/** Add a pair; the plates stay sorted heaviest inside, as they're loaded */
export const addPair = (side: number[], kg: number) => [...side, kg].sort((a, b) => b - a)

/**
 * The plates for one side that make `total`: the fewest, biggest first, as a
 * meet's loading chart does (85 kg on a 20 kg bar with collars: 25 + 5).
 * Below the empty bar it's an empty side.
 */
export function platesFor(total: number, loadout: Loadout): number[] {
  let left = (total - emptyBar(loadout)) / 2
  const side: number[] = []
  for (const p of PLATES) {
    // A small tolerance, so 0.1 + 0.2-style float sums don't drop a plate
    while (left >= p.kg - 1e-9) {
      side.push(p.kg)
      left -= p.kg
    }
  }
  return side
}
