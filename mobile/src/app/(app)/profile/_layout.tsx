import { Stack } from 'expo-router'
import { useT } from '../../../i18n'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The Profile tab is a stack: the page itself, plus what opens from it.
 *
 *   index     the profile: readiness, load, bodyweight, stats, settings
 *   edit      edit profile (modal, with Cancel / Save)
 *   focus     training focus: what you train most (sheet; a tap saves)
 *   setup     training setup: equipment and injuries
 *   security  password and sessions
 *
 * Every screen reads and writes useProfileStore, so a save shows on the page
 * as soon as the modal closes. (Sleep and nutrition logging are left out of
 * the app for now.)
 */
export default function ProfileStack() {
  const { t } = useT()
  const colors = useThemeColors()
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.neutral[900] },
        headerStyle: { backgroundColor: colors.neutral[900] },
        headerTintColor: colors.neutral[100],
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="edit" options={{ title: t('profile.editTitle'), presentation: 'modal' }} />
      <Stack.Screen
        name="focus"
        options={{
          headerShown: false,
          presentation: 'formSheet',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: colors.neutral[800] },
        }}
      />
      <Stack.Screen name="setup" options={{ title: t('profile.trainingSetup') }} />
      <Stack.Screen name="security" options={{ title: t('profile.security') }} />
    </Stack>
  )
}
