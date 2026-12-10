import { useState } from 'react'
import { LayoutChangeEvent, Pressable, Text, View } from 'react-native'
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg'
import { useT } from '../../i18n'
import type { HistorySession } from '../../lib/liftStats'
import { sessionMax } from '../../lib/liftStats'
import { useThemeColors } from '../../theme/useThemeColors'

/**
 * The lifting screens' charts, drawn with react-native-svg. Each measures its
 * width with onLayout (phones differ), then maps values to pixels. Text sits
 * in normal <Text> views over or under the <Svg>, so it follows the theme.
 */

/** A tiny trend line with its last point filled (home: each lift's last 8 sessions) */
export function Sparkline({ values, width = 64, height = 28 }: { values: number[]; width?: number; height?: number }) {
  const { teal } = useThemeColors()
  if (values.length < 2) return <View style={{ width, height }} />
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = Math.max(1, hi - lo)
  const pts = values.map((v, i) => [3 + (i * (width - 6)) / (values.length - 1), height - 3 - ((v - lo) / span) * (height - 6)])
  const last = pts[pts.length - 1]
  return (
    <Svg width={width} height={height}>
      <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={teal} strokeWidth={1.5} strokeLinejoin="round" />
      <Circle cx={last[0]} cy={last[1]} r={3} fill={teal} />
    </Svg>
  )
}

/** A max's history as steps (Maxes screen); dashed and grey for an estimate */
export function StepLine({ points, estimate, width = 72, height = 30 }: { points: number[]; estimate?: boolean; width?: number; height?: number }) {
  const colors = useThemeColors()
  const stroke = estimate ? colors.neutral[300] : colors.teal
  if (points.length === 0 || estimate) {
    return (
      <Svg width={width} height={height}>
        <Line x1={2} y1={height / 2} x2={width - 6} y2={height / 2} stroke={stroke} strokeWidth={1.5} strokeDasharray="3 3" />
        <Circle cx={width - 4} cy={height / 2} r={2.5} fill={stroke} />
      </Svg>
    )
  }
  const lo = Math.min(...points)
  const span = Math.max(1, Math.max(...points) - lo)
  const y = (v: number) => height - 4 - ((v - lo) / span) * (height - 8)
  const step = (width - 8) / Math.max(1, points.length)
  let d = `M2 ${y(points[0])}`
  points.forEach((p, i) => {
    if (i > 0) d += ` H${2 + i * step} V${y(p)}`
  })
  d += ` H${width - 4}`
  return (
    <Svg width={width} height={height}>
      <Path d={d} fill="none" stroke={stroke} strokeWidth={1.5} />
      <Circle cx={width - 4} cy={y(points[points.length - 1])} r={2.5} fill={stroke} />
    </Svg>
  )
}

const PLOT_H = 220
const LEFT = 34
const RIGHT = 10
const TOP = 12
const BOTTOM = 24

/**
 * One lift over time: a column of sets per session. The top set is a dot in
 * the colour of how it felt, the other sets small grey dots, misses red
 * crosses. The teal line is the max at the time; the band under it is 80–100%.
 * In % mode every set is drawn against its session's max. Tap a column to
 * pick that session.
 */
export function LiftChart({
  sessions, currentMax, mode, selected, onSelect,
}: {
  sessions: HistorySession[]
  currentMax: number | null
  mode: 'kg' | 'pct'
  selected: string | null
  onSelect: (sessionId: string) => void
}) {
  const colors = useThemeColors()
  const { intl } = useT()
  const [width, setWidth] = useState(0)
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)

  const pct = mode === 'pct'
  const value = (s: HistorySession, w: number) => {
    const max = sessionMax(s, currentMax)
    return pct ? (max ? (w / max) * 100 : null) : w
  }
  const all: number[] = []
  for (const s of sessions) for (const set of s.sets) {
    const v = value(s, set.weight)
    if (v != null) all.push(v)
  }
  const maxLine = (s: HistorySession) => (pct ? 100 : sessionMax(s, currentMax))
  for (const s of sessions) {
    const m = maxLine(s)
    if (m != null) all.push(m)
  }
  const lo = all.length ? Math.floor((Math.min(...all) * 0.95) / 10) * 10 : 0
  const hi = all.length ? Math.ceil((Math.max(...all) * 1.04) / 10) * 10 : 100
  const span = Math.max(10, hi - lo)

  const t0 = sessions.length ? Date.parse(sessions[0].date) : 0
  const t1 = sessions.length ? Date.parse(sessions[sessions.length - 1].date) : 1
  const plotW = Math.max(1, width - LEFT - RIGHT)
  const x = (date: string) => LEFT + (t1 === t0 ? plotW / 2 : ((Date.parse(date) - t0) / (t1 - t0)) * plotW)
  const y = (v: number) => TOP + (1 - (v - lo) / span) * (PLOT_H - TOP - BOTTOM)

  // Gridlines every 10 (or 20 when tall)
  const stepY = span > 60 ? 20 : 10
  const grid: number[] = []
  for (let v = Math.ceil(lo / stepY) * stepY; v <= hi; v += stepY) grid.push(v)

  // Month ticks: the first session of each month
  const months: { x: number; label: string }[] = []
  let lastMonth = ''
  for (const s of sessions) {
    const d = new Date(s.date)
    const key = `${d.getFullYear()}-${d.getMonth()}`
    if (key !== lastMonth) {
      lastMonth = key
      months.push({ x: x(s.date), label: d.toLocaleDateString(intl, { month: 'short' }) })
    }
  }

  // The max as a step line across sessions
  let maxPath = ''
  sessions.forEach((s, i) => {
    const m = maxLine(s)
    if (m == null) return
    const px = x(s.date)
    maxPath += maxPath ? ` H${px} V${y(m)}` : `M${i === 0 ? LEFT : px} ${y(m)}`
  })
  if (maxPath) maxPath += ` H${LEFT + plotW}`
  const lastMax = sessions.length ? maxLine(sessions[sessions.length - 1]) : null

  const pick = (locationX: number) => {
    if (sessions.length === 0) return
    const nearest = sessions.reduce((a, b) => (Math.abs(x(b.date) - locationX) < Math.abs(x(a.date) - locationX) ? b : a))
    onSelect(nearest.sessionId)
  }

  return (
    <Pressable onPress={(e) => pick(e.nativeEvent.locationX)} onLayout={onLayout} style={{ height: PLOT_H }} accessibilityRole="adjustable">
      {width > 0 && (
        <View pointerEvents="none">
          <Svg width={width} height={PLOT_H}>
            {grid.map((v) => (
              <Line key={v} x1={LEFT} x2={LEFT + plotW} y1={y(v)} y2={y(v)} stroke={colors.neutral[700]} strokeWidth={1} />
            ))}
            {lastMax != null && (
              <Rect x={LEFT} width={plotW} y={y(lastMax)} height={Math.max(0, y(lastMax * 0.8) - y(lastMax))} fill={colors.teal} opacity={0.08} />
            )}
            {maxPath ? <Path d={maxPath} stroke={colors.teal} strokeWidth={1.5} fill="none" /> : null}
            {selected && sessions.some((s) => s.sessionId === selected) && (
              <Line
                x1={x(sessions.find((s) => s.sessionId === selected)!.date)}
                x2={x(sessions.find((s) => s.sessionId === selected)!.date)}
                y1={TOP} y2={PLOT_H - BOTTOM}
                stroke={colors.neutral[300]} strokeDasharray="3 3" strokeWidth={1}
              />
            )}
            {sessions.map((s) => {
              const made = s.sets.filter((set) => set.madeReps > 0)
              const top = made.length ? made.reduce((a, b) => (b.weight > a.weight ? b : a)) : null
              const px = x(s.date)
              return s.sets.map((set, i) => {
                const v = value(s, set.weight)
                if (v == null) return null
                const py = y(v)
                if (set.madeReps < set.reps) {
                  return (
                    <Path key={`${s.sessionId}-${i}`} d={`M${px - 4} ${py - 4} L${px + 4} ${py + 4} M${px + 4} ${py - 4} L${px - 4} ${py + 4}`} stroke={colors.miss} strokeWidth={1.8} />
                  )
                }
                if (set === top) {
                  return <Circle key={`${s.sessionId}-${i}`} cx={px} cy={py} r={5} fill={s.feel ? colors.feel[s.feel] : colors.teal} />
                }
                return <Circle key={`${s.sessionId}-${i}`} cx={px} cy={py} r={2} fill={colors.neutral[400]} />
              })
            })}
          </Svg>
          {grid.map((v) => (
            <Text key={v} className="absolute text-[10px] text-dark-300" style={{ left: 0, top: y(v) - 7, width: LEFT - 6, textAlign: 'right' }}>
              {v}
            </Text>
          ))}
          {lastMax != null && (
            <Text className="absolute text-[10px] font-semibold text-brand-teal" style={{ right: RIGHT, top: y(lastMax) - 15 }}>
              max {pct ? '100%' : Math.round(lastMax)}
            </Text>
          )}
          {months.map((m, i) => (
            <Text key={i} className="absolute text-[10px] text-dark-300" style={{ left: m.x - 14, top: PLOT_H - BOTTOM + 6, width: 28, textAlign: 'center' }}>
              {m.label}
            </Text>
          ))}
        </View>
      )}
    </Pressable>
  )
}

/** Reps per week, stacked by band of the max: <70, 70–79, 80–89, 90+ */
export function IntensityBars({ weeks }: { weeks: { week: number; bands: [number, number, number, number] }[] }) {
  const colors = useThemeColors()
  const { intl } = useT()
  const [width, setWidth] = useState(0)
  const H = 120
  const top = Math.max(10, ...weeks.map((w) => w.bands.reduce((a, b) => a + b, 0)))
  const ceiling = Math.ceil(top / 10) * 10
  const plotW = Math.max(1, width - 24)
  const slot = plotW / Math.max(1, weeks.length)
  const barW = Math.max(3, Math.min(18, slot * 0.7))
  const label = (w: number) => new Date(w).toLocaleDateString(intl, { day: 'numeric', month: 'short' })
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <View>
          <Svg width={width} height={H}>
            {[0, ceiling / 2, ceiling].map((v) => (
              <Line key={v} x1={24} x2={width} y1={H - (v / ceiling) * (H - 6)} y2={H - (v / ceiling) * (H - 6)} stroke={colors.neutral[700]} />
            ))}
            {weeks.map((w, i) => {
              let yAt = H
              return w.bands.map((n, b) => {
                const h = (n / ceiling) * (H - 6)
                yAt -= h
                return n > 0 ? (
                  <Rect key={`${i}-${b}`} x={24 + i * slot + (slot - barW) / 2} y={yAt} width={barW} height={h} fill={colors.intensity[b]} />
                ) : null
              })
            })}
          </Svg>
          {[0, ceiling / 2, ceiling].map((v) => (
            <Text key={v} className="absolute text-[10px] text-dark-300" style={{ left: 0, top: H - (v / ceiling) * (H - 6) - 7, width: 20, textAlign: 'right' }}>
              {v}
            </Text>
          ))}
          {weeks.length > 0 && (
            <View className="mt-1 flex-row justify-between pl-6">
              <Text className="text-[10px] text-dark-300">{label(weeks[0].week)}</Text>
              {weeks.length > 2 && <Text className="text-[10px] text-dark-300">{label(weeks[Math.floor(weeks.length / 2)].week)}</Text>}
              <Text className="text-[10px] text-dark-300">{label(weeks[weeks.length - 1].week)}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  )
}

/**
 * A ratio on its scale: the shaded part is the typical range for
 * weightlifters, the white tick is yours. Out-of-scale values sit at the edge.
 */
export function RangeBar({ value, low, high }: { value: number; low: number; high: number }) {
  const lo = Math.min(low - 8, value - 2)
  const hi = Math.max(high + 8, value + 2)
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%` as const
  return (
    <View>
      <View className="h-1.5 justify-center rounded-full bg-dark-600">
        <View className="absolute h-2.5 rounded-sm bg-brand-teal/40" style={{ left: at(low), width: `${((high - low) / (hi - lo)) * 100}%` }} />
        <View className="absolute h-5 w-[3px] rounded-full bg-dark-100" style={{ left: at(value), marginLeft: -1.5 }} />
      </View>
      <View className="mt-2 flex-row justify-between">
        <Text className="text-[11px] text-dark-300">{Math.round(lo)}%</Text>
        <Text className="text-[11px] text-dark-300">{Math.round(hi)}%</Text>
      </View>
    </View>
  )
}
