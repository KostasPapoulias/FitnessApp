import * as Haptics from 'expo-haptics'
import { useRef, useState } from 'react'
import type { GestureResponderEvent, ViewProps } from 'react-native'

/**
 * Touch handling for a chart, without a gesture library: React Native's
 * responder system (the props below go on the chart's <View>).
 *
 *   tap         → onPick(x) on release
 *   drag across → "scrubbing": onPick(x) as the finger moves, and
 *                 onScrubChange(true) so the screen can stop its ScrollView
 *   hold still  → onLongPress() (opens the big chart), with a haptic tick
 *
 * How the responder system decides: on touch start the chart asks to be the
 * responder (onStartShouldSetResponder). When the finger then moves up or
 * down, the ScrollView asks to take over (onResponderTerminationRequest) and
 * we let it, so the page still scrolls over the chart. Once the drag is
 * sideways we're scrubbing and refuse, so the page stays put.
 *
 * x is measured from the chart's left edge: pageX minus where the chart
 * starts, which is worked out once on touch start (pageX − locationX).
 * locationX alone can jump when the finger crosses child views.
 */
export function useScrub({
  onPick, onScrubChange, onLongPress,
}: {
  onPick: (x: number) => void
  onScrubChange?: (active: boolean) => void
  onLongPress?: () => void
}): { scrubbing: boolean; handlers: ViewProps } {
  const [scrubbing, setScrubbing] = useState(false)
  const active = useRef(false)
  const origin = useRef(0)
  const start = useRef({ x: 0, y: 0 })
  const moved = useRef(false)
  const longPressed = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  const stop = () => {
    clearTimer()
    if (active.current) {
      active.current = false
      setScrubbing(false)
      onScrubChange?.(false)
    }
  }
  const xOf = (e: GestureResponderEvent) => e.nativeEvent.pageX - origin.current

  const handlers: ViewProps = {
    onStartShouldSetResponder: () => true,
    onResponderGrant: (e) => {
      const { pageX, pageY, locationX } = e.nativeEvent
      origin.current = pageX - locationX
      start.current = { x: pageX, y: pageY }
      moved.current = false
      longPressed.current = false
      if (onLongPress) {
        timer.current = setTimeout(() => {
          longPressed.current = true
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
          onLongPress()
        }, 450)
      }
    },
    onResponderMove: (e) => {
      const dx = e.nativeEvent.pageX - start.current.x
      const dy = e.nativeEvent.pageY - start.current.y
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        moved.current = true
        clearTimer()
      }
      if (!active.current && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
        active.current = true
        setScrubbing(true)
        onScrubChange?.(true)
        Haptics.selectionAsync().catch(() => {})
      }
      if (active.current) onPick(xOf(e))
    },
    // Let the ScrollView take a vertical drag; keep a sideways one
    onResponderTerminationRequest: () => !active.current,
    onResponderRelease: (e) => {
      if (!moved.current && !longPressed.current) onPick(xOf(e))
      stop()
    },
    onResponderTerminate: stop,
  }

  return { scrubbing, handlers }
}
