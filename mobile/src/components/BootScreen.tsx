import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useRef, useState } from 'react'
import { Image, Platform, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop, Circle } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'

/**
 * The animated launch screen, ported from the web's `#boot` (frontend/index.html).
 *
 * How the hand-off works:
 * 1. The phone shows the NATIVE splash (app.json → expo-splash-screen): #111111
 *    with the logo centred, 104 wide. It's a still image; it can't animate.
 * 2. This screen's first frame is identical: same colour, same logo, same
 *    place. When the logo has loaded, the native splash is hidden, and nothing
 *    visibly changes.
 * 3. Then the extras animate in around the logo: the teal glow, the orbit with
 *    its two dots, the wordmark and the sliding bar. The logo itself doesn't
 *    animate in (the web's entrance would replay it, as a "pop").
 * 4. When the app is ready (`done`) and it has been up at least MIN_BOOT_MS,
 *    it fades out and the app is underneath.
 *
 * Always dark, whatever the theme: the native splash can't know the in-app
 * theme, and the two must match.
 *
 * Not ported: the web's sheen across the logo, which needs a mask (a native
 * package). Reduced motion (an iOS/Android accessibility setting) drops the
 * orbit spin and the bar, like the web.
 */

const BACKGROUND = '#111111'
const TEAL = '#00D4AA'
const ORANGE = '#F97316'

const LOGO_W = 104
const LOGO_H = (LOGO_W * 331) / 348 // logo-mark.png is 348×331
const STAGE = 176 // glow size
const ORBIT = 152
const BAR_W = 92
const BAR_SPAN = BAR_W * 0.38

/** Shortest time on screen, so the animation isn't cut off on a fast launch */
const MIN_BOOT_MS = 900
const FADE_MS = 320

export function BootScreen({ done, onHidden }: { done: boolean; onHidden: () => void }) {
  const reducedMotion = useReducedMotion()
  const [minElapsed, setMinElapsed] = useState(false)
  const nativeHidden = useRef(false)

  const screen = useSharedValue(1)
  const glow = useSharedValue(0)
  const orbitIn = useSharedValue(0)
  const spin = useSharedValue(0)
  const word = useSharedValue(0)
  const bar = useSharedValue(0)
  const slide = useSharedValue(0)

  /** Our identical first frame is on screen: drop the native splash */
  const hideNative = () => {
    if (nativeHidden.current) return
    nativeHidden.current = true
    void SplashScreen.hideAsync()
  }

  // Entrance, and the minimum display time
  useEffect(() => {
    glow.set(withTiming(1, { duration: 400 }))
    orbitIn.set(withTiming(1, { duration: 400 }))
    word.set(withDelay(420, withTiming(1, { duration: 600, easing: Easing.out(Easing.ease) })))
    if (!reducedMotion) {
      spin.set(withRepeat(withTiming(1, { duration: 3400, easing: Easing.linear }), -1))
      bar.set(withDelay(560, withTiming(1, { duration: 600 })))
      slide.set(withRepeat(withTiming(1, { duration: 1500, easing: Easing.bezier(0.65, 0, 0.35, 1) }), -1))
    }
    const timer = setTimeout(() => setMinElapsed(true), MIN_BOOT_MS)
    // Safety net: if the logo never reports loaded, don't keep the native splash forever
    const fallback = setTimeout(hideNative, 1000)
    return () => {
      clearTimeout(timer)
      clearTimeout(fallback)
    }
    // Runs once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Exit: fade the whole screen, then tell the layout to remove it
  useEffect(() => {
    if (!done || !minElapsed) return
    screen.set(
      withTiming(0, { duration: FADE_MS }, (finished) => {
        if (finished) scheduleOnRN(onHidden)
      })
    )
  }, [done, minElapsed, screen, onHidden])

  const screenStyle = useAnimatedStyle(() => ({ opacity: screen.get() }))
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.get() }))
  const orbitStyle = useAnimatedStyle(() => ({
    opacity: orbitIn.get(),
    transform: [{ rotate: `${spin.get() * 360}deg` }],
  }))
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.get(),
    transform: [{ translateY: (1 - word.get()) * 4 }],
  }))
  const barStyle = useAnimatedStyle(() => ({ opacity: bar.get() }))
  // The web's translateX(-110%) → translateX(370%), as a share of the span's width
  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: BAR_SPAN * (-1.1 + slide.get() * 4.8) }],
  }))

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, screenStyle]}>
      {/* Everything is centred on the screen's middle, where the native splash puts the logo */}
      <View style={styles.center}>
        <Animated.View style={[styles.layer, glowStyle]}>
          <Svg width={STAGE} height={STAGE}>
            <Defs>
              <RadialGradient id="bootGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={TEAL} stopOpacity={0.26} />
                <Stop offset="42%" stopColor={TEAL} stopOpacity={0.08} />
                <Stop offset="70%" stopColor={TEAL} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={STAGE / 2} cy={STAGE / 2} r={STAGE / 2} fill="url(#bootGlow)" />
          </Svg>
        </Animated.View>

        <Animated.View style={[styles.layer, styles.orbit, orbitStyle]}>
          <View style={[styles.dot, styles.dotA]} />
          <View style={[styles.dot, styles.dotB]} />
        </Animated.View>

        <Image
          source={require('../../assets/brand/logo-mark.png')}
          style={{ width: LOGO_W, height: LOGO_H }}
          onLoad={hideNative}
          accessibilityLabel="SomaTrack"
        />
      </View>

      {/* Wordmark and bar, below the 176px stage */}
      <View style={styles.below}>
        <Animated.View style={wordStyle}>
          {/* letterSpacing pads after the last letter too; the paddingLeft re-centres the word (the web's text-indent) */}
          <Text style={styles.word}>SOMATRACK</Text>
        </Animated.View>
        <Animated.View style={[styles.bar, barStyle]}>
          <Animated.View style={[styles.barSpan, slideStyle]}>
            <Svg width={BAR_SPAN} height={2}>
              <Defs>
                <LinearGradient id="bootBar" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0%" stopColor={TEAL} stopOpacity={0} />
                  <Stop offset="50%" stopColor={TEAL} stopOpacity={1} />
                  <Stop offset="100%" stopColor={TEAL} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width={BAR_SPAN} height={2} rx={1} fill="url(#bootBar)" />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>
    </Animated.View>
  )
}

/** A glowing dot. iOS can colour a shadow; Android can't, so there it's just the dot */
const glowShadow = (color: string, radius: number) =>
  Platform.OS === 'ios'
    ? { shadowColor: color, shadowOpacity: 0.9, shadowRadius: radius, shadowOffset: { width: 0, height: 0 } }
    : {}

/** Plain StyleSheet here: fixed brand values, the same in light and dark */
const styles = StyleSheet.create({
  screen: { backgroundColor: BACKGROUND },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  orbit: {
    width: ORBIT,
    height: ORBIT,
    borderRadius: ORBIT / 2,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 170, 0.10)',
  },
  dot: { position: 'absolute', left: '50%', borderRadius: 999 },
  dotA: { top: -3, width: 5, height: 5, marginLeft: -2.5, backgroundColor: ORANGE, ...glowShadow(ORANGE, 5) },
  dotB: { bottom: -2, width: 3, height: 3, marginLeft: -1.5, backgroundColor: TEAL, ...glowShadow(TEAL, 4) },
  below: { position: 'absolute', top: '50%', left: 0, right: 0, marginTop: STAGE / 2 + 22, alignItems: 'center' },
  word: { fontSize: 10, letterSpacing: 3.8, paddingLeft: 3.8, color: '#888888' },
  bar: {
    marginTop: 18,
    width: BAR_W,
    height: 2,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  barSpan: { width: BAR_SPAN, height: 2 },
})
