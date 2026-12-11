import { Stack } from 'expo-router'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The AI tab is a stack:
 *
 *   index        the hub: what the coach knows about you, quick questions,
 *                New chat, your recent chats
 *   [threadId]   one conversation. `new` is a chat not saved yet: the server
 *                creates the thread with its first message. `?ask=` sends a
 *                first message on open (the hub's quick questions).
 */
export default function AiStack() {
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
      <Stack.Screen name="[threadId]" options={{ title: '', headerBackButtonDisplayMode: 'minimal' }} />
    </Stack>
  )
}
