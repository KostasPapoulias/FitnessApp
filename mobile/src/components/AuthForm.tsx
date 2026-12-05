import { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { LanguageSwitch } from './LanguageSwitch'
import { Screen } from './Screen'

/**
 * Shared frame of Login and Register: language pill top-right, title, the
 * form in the middle, a footer link. KeyboardAvoidingView + ScrollView keep
 * the focused field visible above the keyboard (the web got that for free).
 */
export function AuthForm({ subtitle, children, footer }: {
  subtitle: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-between"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="items-end">
            <LanguageSwitch />
          </View>

          <View className="flex-1 justify-center py-10">
            <View className="mb-10">
              <Text className="text-4xl font-bold text-white">SomaTrack</Text>
              <Text className="mt-2 text-dark-300">{subtitle}</Text>
            </View>
            <View className="gap-4">{children}</View>
          </View>

          <View className="flex-row justify-center">{footer}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}
