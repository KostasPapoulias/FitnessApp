import { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { LanguageSwitch } from './LanguageSwitch'
import { Screen } from './Screen'

/**
 * Shared frame of Login and Register: language pill top-right, title, the
 * form in the middle, a footer link.
 *
 * Keyboard: KeyboardAwareScrollView (react-native-keyboard-controller) instead
 * of RN's KeyboardAvoidingView. KeyboardAvoidingView re-laid-out the whole page
 * with a generic animation: native inputs snapped while labels slid, and every
 * small keyboard height change (the saved-passwords bar hiding and reappearing
 * when moving email → password) made the page jump. This one leaves the layout
 * alone and only scrolls — frame by frame with the keyboard — when the focused
 * field would actually be covered.
 *
 * NativeWind's className only works on React Native's own components, so this
 * third-party scroll view is styled with contentContainerStyle.
 */
export function AuthForm({ subtitle, children, footer }: {
  subtitle: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <Screen>
      <KeyboardAwareScrollView
        // Space kept between the focused field and the top of the keyboard
        bottomOffset={24}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="items-end">
          <LanguageSwitch />
        </View>

        <View className="flex-1 justify-center py-10">
          <View className="mb-10">
            <Text className="text-4xl font-bold text-dark-100">SomaTrack</Text>
            <Text className="mt-2 text-dark-300">{subtitle}</Text>
          </View>
          <View className="gap-4">{children}</View>
        </View>

        <View className="flex-row justify-center">{footer}</View>
      </KeyboardAwareScrollView>
    </Screen>
  )
}
