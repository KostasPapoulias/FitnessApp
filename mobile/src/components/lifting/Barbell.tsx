import { View } from 'react-native'
import Svg, { Defs, Ellipse, G, Line, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { COLLAR_MM, plate, PLATES, SLEEVE_MM } from '../../lib/plates'

/**
 * A loaded barbell, seen from the front: plates in IWF colours and sizes,
 * heaviest inside, collars outside. Drawn in a fixed 360 × 190 box (viewBox)
 * and scaled to the width it's given, so it stays sharp at any size.
 *
 * The colours are fixed, not themed: plates and steel look the same in light
 * and dark (like the boot screen's brand colours).
 *
 * With `onPressPair`, tapping a plate on either side takes that pair off.
 */

const W = 360
const H = 190
/** The bar's centre line */
const CY = 92
/** A full-size (450 mm) plate, drawn */
const FULL = 168
/** One sleeve, drawn; plates are scaled from millimetres to fit it */
const SLEEVE = 122
const PX_PER_MM = SLEEVE / SLEEVE_MM
const STOP = 8
const EDGE = 4
/** Where the sleeves end, inside: the stops sit here */
const LEFT_IN = EDGE + SLEEVE
const RIGHT_IN = W - EDGE - SLEEVE

/** Mix a #RRGGBB colour toward black (amount < 0) or white (amount > 0) */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16)
  const target = amount < 0 ? 0 : 255
  const t = Math.abs(amount)
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - t) + target * t)
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`
}

/** Change plates get thin on screen; never under 4.5 px, so each stays visible and tappable */
const plateWidth = (kg: number) => Math.max(4.5, plate(kg).thickness * PX_PER_MM)

export function Barbell({
  side, collars, height = 150, onPressPair, onPressCollars,
}: {
  /** One side's plates, heaviest first (the other side mirrors it) */
  side: number[]
  collars: boolean
  height?: number
  onPressPair?: (index: number) => void
  onPressCollars?: () => void
}) {
  // Each side's plates, from the stop outward: x of the inner face, width, height
  const pieces: { kg: number; i: number; w: number; h: number; left: number; right: number }[] = []
  let out = 0
  side.forEach((kg, i) => {
    const w = plateWidth(kg)
    const h = FULL * plate(kg).size
    pieces.push({ kg, i, w, h, left: LEFT_IN - out - w, right: RIGHT_IN + out })
    out += w + 0.8
  })
  const collarW = COLLAR_MM * PX_PER_MM

  return (
    <View style={{ width: '100%', height }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          {/* Chrome: a bright band near the top, darker below, like polished steel under light */}
          <LinearGradient id="chrome" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#6B7178" />
            <Stop offset="0.28" stopColor="#F1F3F5" />
            <Stop offset="0.5" stopColor="#B4BAC1" />
            <Stop offset="1" stopColor="#4B5056" />
          </LinearGradient>
          {/* The shaft is a duller, knurled steel */}
          <LinearGradient id="shaft" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#4A4F55" />
            <Stop offset="0.4" stopColor="#A3A9B0" />
            <Stop offset="1" stopColor="#3C4045" />
          </LinearGradient>
          {/* Light from above on every plate's rim */}
          <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.28} />
            <Stop offset="0.18" stopColor="#FFFFFF" stopOpacity={0.06} />
            <Stop offset="0.65" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.32} />
          </LinearGradient>
          {/* Each plate colour, rounded across its thickness: dark edges, a highlight off-centre */}
          {PLATES.map((p) => (
            <LinearGradient key={p.kg} id={`plate-${p.kg}`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={shade(p.color, -0.45)} />
              <Stop offset="0.3" stopColor={p.color} />
              <Stop offset="0.55" stopColor={shade(p.color, 0.22)} />
              <Stop offset="0.8" stopColor={p.color} />
              <Stop offset="1" stopColor={shade(p.color, -0.45)} />
            </LinearGradient>
          ))}
          <RadialGradient id="floor" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#000000" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {/* A soft shadow on the platform, under the plates */}
        <Ellipse cx={W / 2} cy={CY + FULL / 2 + 8} rx={W / 2 - 6} ry={7} fill="url(#floor)" />

        {/* Shaft, with the two knurled grips */}
        <Rect x={LEFT_IN + STOP} y={CY - 3.5} width={RIGHT_IN - LEFT_IN - STOP * 2} height={7} fill="url(#shaft)" />
        {[LEFT_IN + STOP + 10, RIGHT_IN - STOP - 40].map((x0) =>
          Array.from({ length: 12 }, (_, k) => (
            <Line key={`${x0}-${k}`} x1={x0 + k * 2.5} y1={CY - 3.5} x2={x0 + k * 2.5} y2={CY + 3.5} stroke="#2A2D31" strokeOpacity={0.45} strokeWidth={0.8} />
          )),
        )}

        {/* Sleeves and their stops */}
        <Rect x={EDGE} y={CY - 6} width={SLEEVE} height={12} rx={2} fill="url(#chrome)" />
        <Rect x={RIGHT_IN} y={CY - 6} width={SLEEVE} height={12} rx={2} fill="url(#chrome)" />
        <Rect x={LEFT_IN} y={CY - 15} width={STOP} height={30} rx={1.5} fill="url(#chrome)" />
        <Rect x={RIGHT_IN - STOP} y={CY - 15} width={STOP} height={30} rx={1.5} fill="url(#chrome)" />

        {/* Plates, both sides; a tap on either takes the pair off */}
        {pieces.map((p) => (
          <G key={p.i} onPress={onPressPair ? () => onPressPair(p.i) : undefined}>
            {[p.left, p.right].map((x) => (
              <G key={x}>
                <Rect x={x} y={CY - p.h / 2} width={p.w} height={p.h} rx={Math.min(2.5, p.w / 2)} fill={`url(#plate-${p.kg})`} />
                <Rect x={x} y={CY - p.h / 2} width={p.w} height={p.h} rx={Math.min(2.5, p.w / 2)} fill="url(#sheen)" />
                <Rect x={x} y={CY - p.h / 2} width={p.w} height={p.h} rx={Math.min(2.5, p.w / 2)} fill="none" stroke="#000000" strokeOpacity={0.35} strokeWidth={0.6} />
              </G>
            ))}
          </G>
        ))}

        {/* Collars, outside the last plate: a clamp with a lever */}
        {collars && (
          <G onPress={onPressCollars}>
            {[LEFT_IN - out - collarW, RIGHT_IN + out].map((x) => (
              <G key={x}>
                <Rect x={x} y={CY - 17} width={collarW} height={34} rx={2.5} fill="url(#chrome)" />
                <Rect x={x + collarW / 2 - 1.2} y={CY - 17} width={2.4} height={34} fill="#2A2D31" fillOpacity={0.35} />
                <Rect x={x + collarW / 2 - 2} y={CY - 27} width={4} height={11} rx={2} fill="#1F2226" />
              </G>
            ))}
          </G>
        )}
      </Svg>
    </View>
  )
}
