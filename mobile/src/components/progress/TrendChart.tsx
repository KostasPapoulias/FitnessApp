import { ReactNode, useId, useMemo, useRef, useState } from 'react'
import { GestureResponderEvent, Pressable, ScrollView, Text, View } from 'react-native'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'
import { useT } from '../../i18n'
import { useThemeColors } from '../../theme/useThemeColors'
import { StarFilledIcon } from '../icons'

/**
 * The app's line chart, ported from frontend/src/components/progress/TrendChart.tsx:
 * touch and drag to read the nearest point, a filled endpoint, PRs as rings,
 * and a list of every value for reading without dragging.
 *
 * Web vs React Native:
 * - Width: the web measured it with a ResizeObserver; here `onLayout` reports
 *   the View's size once laid out (and again if it changes).
 * - Touch: the web used pointer events. Here the wrapper View becomes the
 *   "responder" for the touch (onStartShouldSetResponder), and gets its
 *   position in `locationX` while the finger moves. Everything drawn inside
 *   has pointerEvents="none", so `locationX` is always measured from the
 *   wrapper's left edge. A vertical swipe is still handed to the page's
 *   ScrollView, so the chart doesn't block scrolling.
 * - Text: the axis labels and tooltip are normal <Text> over the <Svg>, so
 *   they get theme colours from classes.
 * - Colours follow the light/dark theme (useThemeColors) instead of the web's
 *   fixed hex values.
 */

const AXIS_H = 22 // the date row under the plot
const PAD_X = 10
const PAD_TOP = 16 // room for the max label above the line

export interface TrendPoint {
  /** ISO timestamp, for the axis and list (points are spaced by index). */
  at: string
  value: number
  /** Draws a ring (e.g. a PR). */
  marked?: boolean
  /** Extra line in the tooltip and list, e.g. "100kg × 5". */
  detail?: string
}

interface Props {
  points: TrendPoint[]
  /** Value → display string, unit included. */
  format: (value: number) => string
  /** Line and fill colour. Defaults to the theme's teal. */
  color?: string
  /**
   * `auto` fits the data (1RM, bodyweight); `zero` anchors at 0 (values that
   * are already a proportion, like fatigue).
   */
  baseline?: 'auto' | 'zero'
  /** With `baseline: 'zero'`, the domain's top. Defaults to the data's max. */
  ceiling?: number
  /** Minimum visible span, so a flat series stays flat. */
  minSpan?: number
  plotHeight?: number
  /** Column heading in the value list. */
  valueHeader?: string
  /** Shown instead of the plot when there is nothing to draw. */
  empty?: ReactNode
  /** Hint shown when there is exactly one point. */
  singleHint?: string
  /**
   * A tap on the plot (a touch that barely moves and lets go quickly). A drag
   * still scrubs; only a tap calls this, e.g. to open a detail screen.
   */
  onPress?: () => void
  /** Hide the "Show all values" list under the plot. */
  hideValues?: boolean
}

/** A touch that moves less than this (px) and lifts within TAP_MS is a tap */
const TAP_SLOP = 8
const TAP_MS = 350

const fmtDate = (iso: string, intl: string) =>
  new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short' })

const fmtFull = (iso: string, intl: string) =>
  new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short', year: 'numeric' })

export function TrendChart({
  points,
  format,
  color,
  baseline = 'auto',
  ceiling,
  minSpan = 1,
  plotHeight = 120,
  valueHeader,
  empty,
  singleHint,
  onPress,
  hideValues,
}: Props) {
  const { t, intl } = useT()
  const { neutral, teal } = useThemeColors()
  const lineColor = color ?? teal
  const surface = neutral[800] // the card behind the plot
  const grid = neutral[600]

  const [width, setWidth] = useState(0)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [showList, setShowList] = useState(false)
  // Where and when the touch started, to tell a tap from a scrub. A ref, not
  // state: changing it shouldn't re-render
  const touchStart = useRef<{ x: number; at: number; moved: boolean } | null>(null)

  // A gradient is referenced by id, so each chart needs its own. useId gives a
  // stable unique id; SVG ids can't contain its ":" characters.
  const gradientId = `trend${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  const geometry = useMemo(() => {
    if (points.length < 2 || width === 0) return null

    const values = points.map((p) => p.value)
    const rawMin = Math.min(...values)
    const rawMax = Math.max(...values)

    let min: number
    let max: number
    if (baseline === 'zero') {
      min = 0
      max = Math.max(ceiling ?? rawMax, minSpan)
    } else {
      const span = Math.max(rawMax - rawMin, minSpan)
      const padding = span * 0.15
      min = rawMin - padding
      max = rawMax + padding
    }

    const innerW = Math.max(width - PAD_X * 2, 1)
    const innerH = plotHeight - PAD_TOP

    // Spaced by index, not date, so training gaps don't empty the plot
    const x = (i: number) => PAD_X + (i / (points.length - 1)) * innerW
    const y = (value: number) => PAD_TOP + innerH - ((value - min) / (max - min || 1)) * innerH

    const coords = points.map((p, i) => ({ x: x(i), y: y(p.value) }))
    const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
    const area =
      `${line} L${coords[coords.length - 1].x.toFixed(1)},${plotHeight} ` +
      `L${coords[0].x.toFixed(1)},${plotHeight} Z`

    return { coords, line, area, rawMax }
  }, [points, width, baseline, ceiling, minSpan, plotHeight])

  /** The point nearest the finger */
  const scrub = (e: GestureResponderEvent) => {
    if (!geometry) return
    const touchX = e.nativeEvent.locationX
    let nearest = 0
    let best = Infinity
    geometry.coords.forEach((c, i) => {
      const distance = Math.abs(c.x - touchX)
      if (distance < best) {
        best = distance
        nearest = i
      }
    })
    setActiveIndex(nearest)
  }

  if (points.length === 0) {
    return <View className="px-4 pb-4">{empty ?? <Text className="text-xs text-dark-400">{t('chart.empty')}</Text>}</View>
  }

  // A single point is shown as a value, not a line
  if (points.length === 1) {
    return (
      <View className="px-4 py-3">
        <Text className="text-xl font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
          {format(points[0].value)}
        </Text>
        <Text className="mt-1 text-xs text-dark-400">
          {fmtFull(points[0].at, intl)} — {singleHint ?? t('chart.single')}
        </Text>
      </View>
    )
  }

  const active = activeIndex != null ? points[activeIndex] : null
  const activeCoord = activeIndex != null && geometry ? geometry.coords[activeIndex] : null
  const lastCoord = geometry?.coords[geometry.coords.length - 1]
  const clearActive = () => setActiveIndex(null)

  const onGrant = (e: GestureResponderEvent) => {
    touchStart.current = { x: e.nativeEvent.pageX, at: Date.now(), moved: false }
    scrub(e)
  }
  const onMove = (e: GestureResponderEvent) => {
    const start = touchStart.current
    if (start && Math.abs(e.nativeEvent.pageX - start.x) > TAP_SLOP) start.moved = true
    scrub(e)
  }
  const onRelease = () => {
    const start = touchStart.current
    touchStart.current = null
    clearActive()
    if (onPress && start && !start.moved && Date.now() - start.at < TAP_MS) onPress()
  }

  return (
    <>
      <View
        style={{ height: plotHeight + AXIS_H }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        // Touch handling: claim the touch, follow it, let go on release
        onStartShouldSetResponder={() => true}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityHint={onPress ? t('progress.chartA11y') : undefined}
        onAccessibilityTap={onPress}
        // The ScrollView took over (a vertical swipe): drop the tooltip
        onResponderTerminate={clearActive}
      >
        {geometry && (
          <View pointerEvents="none">
            <Svg width={width} height={plotHeight}>
              {/* Grid lines */}
              {[0, 0.5, 1].map((f) => {
                const y = PAD_TOP + (plotHeight - PAD_TOP) * f
                return <Line key={f} x1={PAD_X} x2={width - PAD_X} y1={y} y2={y} stroke={grid} strokeWidth={1} />
              })}

              <Defs>
                <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={lineColor} stopOpacity={0.18} />
                  <Stop offset="100%" stopColor={lineColor} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path d={geometry.area} fill={`url(#${gradientId})`} />
              <Path
                d={geometry.line}
                fill="none"
                stroke={lineColor}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Marked points (PRs) as hollow rings */}
              {points.map((point, i) =>
                point.marked ? (
                  <Circle
                    key={`mark-${i}`}
                    cx={geometry.coords[i].x}
                    cy={geometry.coords[i].y}
                    r={4}
                    fill={surface}
                    stroke={lineColor}
                    strokeWidth={2}
                  />
                ) : null
              )}

              {activeCoord ? (
                <>
                  <Line x1={activeCoord.x} x2={activeCoord.x} y1={PAD_TOP} y2={plotHeight} stroke={grid} strokeWidth={1} />
                  <Circle cx={activeCoord.x} cy={activeCoord.y} r={5} fill={lineColor} stroke={surface} strokeWidth={2} />
                </>
              ) : lastCoord ? (
                // Only the endpoint is filled when idle
                <Circle cx={lastCoord.x} cy={lastCoord.y} r={5} fill={lineColor} stroke={surface} strokeWidth={2} />
              ) : null}
            </Svg>
          </View>
        )}

        {/* First and last date */}
        <View pointerEvents="none" className="flex-row justify-between" style={{ height: AXIS_H, paddingHorizontal: PAD_X, paddingTop: 4 }}>
          <Text className="text-[10px] text-dark-300">{fmtDate(points[0].at, intl)}</Text>
          <Text className="text-[10px] text-dark-300">{fmtDate(points[points.length - 1].at, intl)}</Text>
        </View>

        {/* Top of the range, as text */}
        {geometry && (
          <Text pointerEvents="none" className="absolute left-0 top-0 px-3 text-[10px] text-dark-400" style={{ fontVariant: ['tabular-nums'] }}>
            {format(baseline === 'zero' ? (ceiling ?? geometry.rawMax) : geometry.rawMax)}
          </Text>
        )}

        {/* Tooltip for the touched point, kept inside the chart's edges */}
        {active && activeCoord && (
          <View
            pointerEvents="none"
            className="absolute -top-1 flex-row gap-1.5 rounded-btn border border-dark-500 bg-dark-700 px-2 py-1"
            style={{ left: Math.min(Math.max(activeCoord.x - 45, 0), Math.max(width - 150, 0)) }}
          >
            <Text className="text-[11px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
              {format(active.value)}
            </Text>
            <Text className="text-[11px] text-dark-300">{fmtDate(active.at, intl)}</Text>
            {active.detail ? <Text className="text-[11px] text-dark-300">{active.detail}</Text> : null}
          </View>
        )}
      </View>

      {!hideValues && <Pressable onPress={() => setShowList((v) => !v)} className="px-4 py-2 active:bg-dark-700">
        <Text className="text-xs text-dark-400">
          {showList ? t('chart.hideValues') : t('chart.showValues', { count: points.length })}
        </Text>
      </Pressable>}

      {/* Every value, newest first. Its own small scroll area: nestedScrollEnabled
          lets it scroll inside the page's ScrollView on Android (iOS does it anyway) */}
      {showList && !hideValues && (
        <ScrollView nestedScrollEnabled className="max-h-48 px-4 pb-3">
          <View className="flex-row justify-between py-1">
            <Text className="text-xs text-dark-400">{t('chart.date')}</Text>
            <Text className="text-xs text-dark-400">{valueHeader ?? t('chart.value')}</Text>
          </View>
          {[...points].reverse().map((point, i) => (
            <View key={i} className="flex-row items-center justify-between border-t border-dark-700 py-1.5">
              <Text className="flex-1 text-xs text-dark-200">
                {fmtFull(point.at, intl)}
                {point.detail ? <Text className="text-dark-400">{`  ${point.detail}`}</Text> : null}
              </Text>
              <View className="flex-row items-center gap-1">
                <Text className="text-xs text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                  {format(point.value)}
                </Text>
                {point.marked ? <StarFilledIcon className="h-3 w-3 text-brand-yellow" /> : null}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </>
  )
}
