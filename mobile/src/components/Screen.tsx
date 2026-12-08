import { ReactElement, ReactNode } from 'react'
import { Platform, RefreshControlProps, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Full-screen dark page that stays clear of the notch, the home indicator and
 * (with `scroll`) the tab bar.
 *
 * `scroll` — use it for every screen inside the tabs. Content sits at its own
 * height (no stretching), so don't rely on flex-1 spacers inside it. On iOS the tab bar is
 * translucent and content runs underneath it; iOS pads a scroll view by the
 * bars' height itself when `contentInsetAdjustmentBehavior="always"`. A
 * plain View gets no such help. On Android, native tabs already pad the bottom,
 * so only the status bar (top) needs handling.
 *
 * Insets come from a hook rather than <SafeAreaView className> because
 * NativeWind only styles components it knows about (React Native's own).
 */
export function Screen({
  children,
  className = '',
  scroll = false,
  refreshControl,
}: {
  children: ReactNode
  className?: string
  scroll?: boolean
  /** Pull-to-refresh, for `scroll` screens */
  refreshControl?: ReactElement<RefreshControlProps>
}) {
  const insets = useSafeAreaInsets()

  if (scroll) {
    return (
      <ScrollView
        className="flex-1 bg-dark-900"
        // "always", not "automatic": automatic only pads the axes that can
        // scroll, so a short page (with bouncing off) lost its status-bar and
        // tab-bar padding and slid under the Dynamic Island.
        contentInsetAdjustmentBehavior="always"
        // Short content doesn't scroll or rubber-band; long content does.
        // Pull-to-refresh needs the bounce, so it's kept when there is one.
        alwaysBounceVertical={refreshControl != null}
        refreshControl={refreshControl}
        // No flex-grow here: iOS adds the bar insets ON TOP of the content
        // height, so stretching content to the screen made every page one
        // tab-bar taller than the screen. Content is as tall as it is.
        // (So no flex-1 spacers inside: they have nothing to fill.)
        contentContainerClassName={`px-6 pb-6 ${className}`}
        contentContainerStyle={{ paddingTop: Platform.OS === 'android' ? insets.top + 16 : 16 }}
      >
        {children}
      </ScrollView>
    )
  }

  return (
    <View
      className={`flex-1 bg-dark-900 px-6 ${className}`}
      style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
    >
      {children}
    </View>
  )
}
