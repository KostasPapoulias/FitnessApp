import { useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { captureScreen } from 'react-native-view-shot'
import { scheduleOnRN } from 'react-native-worklets'
import { useThemeStore } from '../store/useThemeStore'

/** How long the old theme takes to dissolve into the new one (ms) */
const CROSSFADE = 400
/** Lets the app re-render in the new colours before the snapshot starts fading */
const SETTLE = 60

/**
 * The light ↔ dark animation: a crossfade from the old colours to the new ones.
 *
 * 1. A theme is picked → useThemeStore sets `pending`.
 * 2. captureScreen() takes a screenshot of the app as it looks now.
 * 3. The screenshot is laid over the whole screen. Once it has loaded (so
 *    it's really covering), commit() switches the theme underneath it.
 * 4. The screenshot fades out, so the old screen dissolves into the new
 *    one: every colour blends straight across, with no blank screen between.
 *
 * Why a screenshot: every colour in the app (classes, tab bar, SVG, status
 * bar) switches at once and can't be animated one by one.
 *
 * Reanimated runs the fade on the UI thread, so it stays smooth while
 * JavaScript re-renders the app. scheduleOnRN calls back into JavaScript when
 * it ends. `.set()` / `.get()` instead of `.value` keep React's lint rules happy.
 *
 * If the screenshot fails (e.g. a build without react-native-view-shot), the
 * theme simply switches without animation.
 *
 * Rendered last in the root layout, so it sits above everything, tab bar included.
 */
export function ThemeTransition() {
  const pending = useThemeStore((s) => s.pending)
  const commit = useThemeStore((s) => s.commit)
  const [snapshot, setSnapshot] = useState<string | null>(null)
  const opacity = useSharedValue(1)

  // 2. A change was requested: photograph the current screen
  useEffect(() => {
    if (!pending) return
    let active = true
    captureScreen({ format: 'jpg', quality: 0.9, result: 'tmpfile' })
      .then((uri) => {
        if (!active) return
        opacity.set(1)
        setSnapshot(uri)
      })
      .catch(() => {
        if (active) commit()
      })
    return () => {
      active = false
    }
  }, [pending, commit, opacity])

  // 3 + 4. The snapshot is on screen: switch underneath, then fade it away
  const onSnapshotShown = () => {
    commit()
    const clear = () => setSnapshot(null)
    opacity.set(
      withDelay(
        SETTLE,
        withTiming(0, { duration: CROSSFADE }, (finished) => {
          if (finished) scheduleOnRN(clear)
        })
      )
    )
  }

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }))

  if (!snapshot) return null

  return (
    <Animated.Image
      source={{ uri: snapshot }}
      onLoad={onSnapshotShown}
      // Couldn't show it: just switch, without animation
      onError={() => {
        commit()
        setSnapshot(null)
      }}
      // Swallows taps while the transition runs
      pointerEvents="auto"
      resizeMode="cover"
      style={[StyleSheet.absoluteFill, style]}
    />
  )
}
