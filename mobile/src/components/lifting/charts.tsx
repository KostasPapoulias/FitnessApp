import { useMemo, useState } from 'react'
import { LayoutChangeEvent, Text, View } from 'react-native'
import Svg, { Circle, G, Line, Path, Polyline, Rect } from 'react-native-svg'
import { useT } from '../../i18n'
import type { HistorySession, WeekNumbers } from '../../lib/liftStats'
import { maxChanges, sessionMax, sessionNumbers, weekStart } from '../../lib/liftStats'
import { useThemeColors } from '../../theme/useThemeColors'
import { useScrub } from './useScrub'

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

const LEFT = 36
const RIGHT = 12
const BOTTOM = 24

/**
 * One lift over time: a column of sets per session. The top set is a dot in
 * the colour of how it felt (a gold ring when it was a personal best), the
 * other sets small grey dots, misses red crosses, and a faint line joins the
 * top sets so the trend reads at a glance.
 *
 * kg:  the teal step line is the max at the time; the band is 80–100% of today's max.
 * %:   every set against its session's max, so 100% is "the max at the time".
 *      Where that max changed, a marker on the 100% line says what it became.
 *
 * Touch (see useScrub): tap a column to pick that session, drag sideways to
 * scrub through sessions with a tooltip, hold to open the big chart.
 * `detailed` (the big chart) adds value labels, week ticks and a fixed tooltip.
 */
export function LiftChart({
  sessions, currentMax, mode, selected, onSelect, height = 230, detailed = false, onScrubChange, onLongPress,
}: {
  sessions: HistorySession[]
  currentMax: number | null
  mode: 'kg' | 'pct'
  selected: string | null
  onSelect: (sessionId: string) => void
  height?: number
  detailed?: boolean
  onScrubChange?: (active: boolean) => void
  onLongPress?: () => void
}) {
  const colors = useThemeColors()
  const { t, intl } = useT()
  const [width, setWidth] = useState(0)
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)

  const TOP = detailed ? 52 : 14
  const pct = mode === 'pct'
  const numbers = useMemo(() => new Map(sessions.map((s) => [s.sessionId, sessionNumbers(s, currentMax)])), [sessions, currentMax])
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
  const y = (v: number) => TOP + (1 - (v - lo) / span) * (height - TOP - BOTTOM)

  // Gridlines every 5, 10 or 20, aiming at 4–8 lines
  const stepY = span / 5 <= 5 ? 5 : span / 5 <= 12 ? 10 : 20
  const grid: number[] = []
  for (let v = Math.ceil(lo / stepY) * stepY; v <= hi; v += stepY) grid.push(v)

  // x ticks: months, or (big chart, up to ~4 months) Mondays spaced ≥ 48 px apart
  const ticks: { x: number; label: string }[] = []
  const days = (t1 - t0) / 86400000
  if (detailed && days <= 130 && sessions.length > 0) {
    const first = weekStart(new Date(t0))
    for (let d = first; d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) {
      if (d.getTime() < t0) continue
      const px = LEFT + (t1 === t0 ? plotW / 2 : ((d.getTime() - t0) / (t1 - t0)) * plotW)
      if (ticks.length && px - ticks[ticks.length - 1].x < 48) continue
      ticks.push({ x: px, label: d.toLocaleDateString(intl, { day: 'numeric', month: 'short' }) })
    }
  } else {
    let lastMonth = ''
    for (const s of sessions) {
      const d = new Date(s.date)
      const key = `${d.getFullYear()}-${d.getMonth()}`
      if (key !== lastMonth) {
        lastMonth = key
        const px = x(s.date)
        if (ticks.length && px - ticks[ticks.length - 1].x < 30) continue
        ticks.push({ x: px, label: d.toLocaleDateString(intl, { month: 'short' }) })
      }
    }
  }

  // The max as a step line across sessions (flat 100% in % mode)
  let maxPath = ''
  sessions.forEach((s, i) => {
    const m = maxLine(s)
    if (m == null) return
    const px = x(s.date)
    maxPath += maxPath ? ` H${px} V${y(m)}` : `M${i === 0 ? LEFT : px} ${y(m)}`
  })
  if (maxPath) maxPath += ` H${LEFT + plotW}`
  const lastMax = sessions.length ? maxLine(sessions[sessions.length - 1]) : null
  const changes = pct ? maxChanges(sessions).filter((c) => c.from != null) : []

  // Each session's top made set, for the dots, the trend line and the labels
  const tops = sessions.flatMap((s) => {
    const made = s.sets.filter((set) => set.madeReps > 0)
    if (!made.length) return []
    const top = made.reduce((a, b) => (b.weight > a.weight ? b : a))
    const v = value(s, top.weight)
    return v == null ? [] : [{ s, top, px: x(s.date), py: y(v), v }]
  })

  const pick = (px: number) => {
    if (sessions.length === 0) return
    const nearest = sessions.reduce((a, b) => (Math.abs(x(b.date) - px) < Math.abs(x(a.date) - px) ? b : a))
    if (nearest.sessionId !== selected) onSelect(nearest.sessionId)
  }
  const { scrubbing, handlers } = useScrub({ onPick: pick, onScrubChange, onLongPress })

  const sel = sessions.find((s) => s.sessionId === selected) ?? null
  const selN = sel ? numbers.get(sel.sessionId)! : null
  const showTip = sel && selN && (scrubbing || detailed)
  const TIP_W = 176

  // Labels over the top sets (big chart), skipping ones that would overlap
  const labels: typeof tops = []
  if (detailed) for (const p of tops) if (!labels.length || p.px - labels[labels.length - 1].px >= 26) labels.push(p)

  return (
    <View
      {...handlers}
      onLayout={onLayout}
      style={{ height }}
      accessibilityRole="adjustable"
      accessibilityHint={t('chart.a11yHint')}
    >
      {width > 0 && (
        <View pointerEvents="none">
          <Svg width={width} height={height}>
            {grid.map((v) => (
              <Line key={v} x1={LEFT} x2={LEFT + plotW} y1={y(v)} y2={y(v)} stroke={colors.neutral[700]} strokeWidth={1} />
            ))}
            {lastMax != null && (
              <Rect x={LEFT} width={plotW} y={y(lastMax)} height={Math.max(0, y(lastMax * 0.8) - y(lastMax))} fill={colors.teal} opacity={0.08} />
            )}
            {maxPath ? <Path d={maxPath} stroke={colors.teal} strokeWidth={1.5} fill="none" /> : null}
            {changes.map((c) => (
              <Circle key={c.sessionId} cx={x(c.date)} cy={y(100)} r={3.5} fill={colors.neutral[800]} stroke={colors.teal} strokeWidth={1.5} />
            ))}
            {sel && (
              <Line x1={x(sel.date)} x2={x(sel.date)} y1={TOP - 4} y2={height - BOTTOM} stroke={colors.neutral[300]} strokeDasharray="3 3" strokeWidth={1} />
            )}
            {tops.length > 1 && (
              <Polyline points={tops.map((p) => `${p.px},${p.py}`).join(' ')} fill="none" stroke={colors.neutral[300]} strokeWidth={1} opacity={0.45} />
            )}
            {sessions.map((s) => {
              const px = x(s.date)
              const top = tops.find((p) => p.s === s)?.top
              const dim = sel != null && s !== sel && scrubbing
              return s.sets.map((set, i) => {
                const v = value(s, set.weight)
                if (v == null) return null
                const py = y(v)
                const key = `${s.sessionId}-${i}`
                if (set.madeReps < set.reps) {
                  return (
                    <Path key={key} d={`M${px - 4} ${py - 4} L${px + 4} ${py + 4} M${px + 4} ${py - 4} L${px - 4} ${py + 4}`} stroke={colors.miss} strokeWidth={1.8} opacity={dim ? 0.4 : 1} />
                  )
                }
                const pr = (set.prs?.length ?? 0) > 0
                if (set === top) {
                  return (
                    <G key={key} opacity={dim ? 0.45 : 1}>
                      {pr && <Circle cx={px} cy={py} r={8.5} fill="none" stroke={colors.pr} strokeWidth={2} />}
                      <Circle cx={px} cy={py} r={s === sel ? 6.5 : 5} fill={s.feel ? colors.feel[s.feel] : colors.teal} />
                    </G>
                  )
                }
                return (
                  <G key={key} opacity={dim ? 0.4 : 1}>
                    {pr && <Circle cx={px} cy={py} r={5} fill="none" stroke={colors.pr} strokeWidth={1.5} />}
                    <Circle cx={px} cy={py} r={2} fill={colors.neutral[400]} />
                  </G>
                )
              })
            })}
          </Svg>

          <Text className="absolute text-[10px] font-semibold text-dark-300" style={{ left: 0, top: TOP - 16, width: LEFT - 6, textAlign: 'right' }}>
            {pct ? '%' : 'kg'}
          </Text>
          {grid.map((v) => (
            <Text key={v} className="absolute text-[10px] text-dark-300" style={{ left: 0, top: y(v) - 7, width: LEFT - 6, textAlign: 'right' }}>
              {v}
            </Text>
          ))}
          {lastMax != null && !showTip && (
            <Text className="absolute text-[10px] font-semibold text-brand-teal" style={{ right: RIGHT, top: y(lastMax) - 15 }}>
              {pct ? t('chart.maxThen') : `max ${Math.round(lastMax)}`}
            </Text>
          )}
          {changes.map((c, i) => {
            // In % mode the line is flat, so say what the max became
            const px = x(c.date)
            const prev = changes[i - 1]
            if (!detailed && prev && px - x(prev.date) < 34) return null
            return (
              <Text key={c.sessionId} className="absolute text-[9px] font-semibold text-brand-teal" style={{ left: px - 20, width: 40, top: y(100) + 6, textAlign: 'center' }}>
                {detailed ? `${c.from}→${c.to}` : `${c.to}`}
              </Text>
            )
          })}
          {labels.map((p) => (
            <Text key={p.s.sessionId} className="absolute text-[9px] text-dark-200" style={{ left: p.px - 16, width: 32, top: p.py - 20, textAlign: 'center' }}>
              {pct ? Math.round(p.v) : p.top.weight}
            </Text>
          ))}
          {ticks.map((m, i) => (
            <Text key={i} className="absolute text-[10px] text-dark-300" style={{ left: m.x - 22, top: height - BOTTOM + 6, width: 44, textAlign: 'center' }}>
              {m.label}
            </Text>
          ))}
          {showTip && sel && selN && (
            <View
              className="absolute rounded-[10px] border border-dark-500 bg-dark-700 px-2.5 py-1.5"
              style={{ top: 2, width: TIP_W, left: Math.min(Math.max(0, x(sel.date) - TIP_W / 2), Math.max(0, width - TIP_W)) }}
            >
              <Text numberOfLines={1} className="text-[12px] font-semibold text-dark-100">
                {new Date(sel.date).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}
                {'  '}{selN.top.weight}×{selN.top.reps}{selN.topPct != null ? ` · ${selN.topPct}%` : ''}
              </Text>
              <Text numberOfLines={1} className="text-[11px] text-dark-300">
                {selN.max ? `max ${selN.max} · ` : ''}{t('chart.liftsN', { n: selN.reps })}{selN.avgPct != null ? ` · ${t('chart.avgPct', { n: selN.avgPct })}` : ''}
                {selN.missed ? ` · ✕${selN.missed}` : ''}{selN.prs.length ? ' · PR' : ''}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  )
}

export type WeekMetric = 'reps' | 'tonnage' | 'avgPct' | 'top'

/**
 * One bar (or point) per week. reps: stacked by band of the max (<70, 70–79,
 * 80–89, 90+); tonnage: kg lifted; avgPct and top: a line, since they're
 * levels rather than amounts. Tap or scrub to pick a week.
 */
export function WeekChart({
  weeks, metric, mode, selected, onSelect, height = 130, onScrubChange,
}: {
  weeks: WeekNumbers[]
  metric: WeekMetric
  mode: 'kg' | 'pct'
  selected: number | null
  onSelect: (week: number) => void
  height?: number
  onScrubChange?: (active: boolean) => void
}) {
  const colors = useThemeColors()
  const { intl } = useT()
  const [width, setWidth] = useState(0)
  const L = 34
  const H = height
  const plotW = Math.max(1, width - L)
  const slot = plotW / Math.max(1, weeks.length)
  const barW = Math.max(3, Math.min(18, slot * 0.7))
  const cx = (i: number) => L + i * slot + slot / 2

  const pick = (px: number) => {
    if (!weeks.length) return
    const i = Math.max(0, Math.min(weeks.length - 1, Math.floor((px - L) / slot)))
    if (weeks[i].week !== selected) onSelect(weeks[i].week)
  }
  const { handlers } = useScrub({ onPick: pick, onScrubChange })

  const levelOf = (w: WeekNumbers) => (metric === 'avgPct' ? w.avgPct : mode === 'pct' ? w.topPct : w.topKg)
  const isLine = metric === 'avgPct' || metric === 'top'
  const amount = (w: WeekNumbers) => (metric === 'tonnage' ? w.tonnage : w.reps)

  let lo = 0
  let ceiling = 10
  if (isLine) {
    const vals = weeks.map(levelOf).filter((v): v is number => v != null)
    lo = vals.length ? Math.floor((Math.min(...vals) - 3) / 5) * 5 : 0
    ceiling = vals.length ? Math.ceil((Math.max(...vals) + 3) / 5) * 5 : 100
  } else {
    const top = Math.max(1, ...weeks.map(amount))
    const step = metric === 'tonnage' ? (top > 5000 ? 2000 : 500) : 10
    ceiling = Math.ceil(top / step) * step
  }
  const yv = (v: number) => H - 4 - ((v - lo) / Math.max(1, ceiling - lo)) * (H - 10)
  const axis = isLine ? [lo, Math.round((lo + ceiling) / 2), ceiling] : [0, ceiling / 2, ceiling]
  const fmtAxis = (v: number) => (metric === 'tonnage' ? (v >= 1000 ? `${Math.round(v / 100) / 10}t` : `${v}`) : `${v}`)
  const label = (w: number) => new Date(w).toLocaleDateString(intl, { day: 'numeric', month: 'short' })
  const linePts = weeks.flatMap((w, i) => {
    const v = levelOf(w)
    return v == null ? [] : [{ i, v }]
  })

  return (
    <View {...handlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <View pointerEvents="none">
          <Svg width={width} height={H}>
            {axis.map((v) => (
              <Line key={v} x1={L} x2={width} y1={yv(v)} y2={yv(v)} stroke={colors.neutral[700]} />
            ))}
            {selected != null && weeks.some((w) => w.week === selected) && (
              <Rect x={L + weeks.findIndex((w) => w.week === selected) * slot} y={0} width={slot} height={H} fill={colors.neutral[600]} opacity={0.5} />
            )}
            {!isLine && weeks.map((w, i) => {
              const x0 = cx(i) - barW / 2
              if (metric === 'tonnage') {
                return w.tonnage > 0 ? <Rect key={i} x={x0} y={yv(w.tonnage)} width={barW} height={H - 4 - yv(w.tonnage)} fill={colors.teal} rx={2} /> : null
              }
              // Reps without a max can't be banded: one plain bar
              const banded = w.bands.reduce((a, b) => a + b, 0)
              if (banded === 0 && w.reps > 0) {
                return <Rect key={i} x={x0} y={yv(w.reps)} width={barW} height={H - 4 - yv(w.reps)} fill={colors.neutral[400]} />
              }
              let yAt = H - 4
              return w.bands.map((n, b) => {
                const h = (n / ceiling) * (H - 10)
                yAt -= h
                return n > 0 ? <Rect key={`${i}-${b}`} x={x0} y={yAt} width={barW} height={h} fill={colors.intensity[b]} /> : null
              })
            })}
            {isLine && linePts.length > 1 && (
              <Polyline points={linePts.map((p) => `${cx(p.i)},${yv(p.v)}`).join(' ')} fill="none" stroke={colors.teal} strokeWidth={2} strokeLinejoin="round" />
            )}
            {isLine && linePts.map((p) => (
              <Circle key={p.i} cx={cx(p.i)} cy={yv(p.v)} r={weeks[p.i].week === selected ? 5 : 3} fill={colors.teal} />
            ))}
          </Svg>
          {axis.map((v) => (
            <Text key={v} className="absolute text-[10px] text-dark-300" style={{ left: 0, top: yv(v) - 7, width: L - 6, textAlign: 'right' }}>
              {fmtAxis(v)}
            </Text>
          ))}
          {weeks.length > 0 && (
            <View className="mt-1 flex-row justify-between" style={{ paddingLeft: L }}>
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
