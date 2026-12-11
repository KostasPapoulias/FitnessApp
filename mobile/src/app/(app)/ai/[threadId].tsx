import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native'
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated'
import { CoachAvatar } from '../../../components/chat/CoachAvatar'
import { MessageBubble, TypingBubble } from '../../../components/chat/MessageBubble'
import { ProposalCard } from '../../../components/chat/ProposalCard'
import { SendIcon } from '../../../components/icons'
import { useTabBarClearance } from '../../../components/workout/ContinueTray'
import { useT } from '../../../i18n'
import { readinessDot } from '../../../lib/fatigueColors'
import { aiService } from '../../../services/ai.service'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { AiProposal, Message } from '../../../types'

/** A chat not saved yet: the server creates the thread with the first message */
const NEW_THREAD = 'new'

/** What the list draws: a message, or a proposal card (under the reply that drafted it) */
type Row = { kind: 'message'; message: Message } | { kind: 'proposal'; proposal: AiProposal }

/**
 * One conversation with the coach, ported from frontend/src/pages/AIChat.tsx.
 *
 * How it's wired:
 * - Messages and proposal cards are local state. Cards are kept apart from
 *   messages because they change (added, dismissed, expired); each carries
 *   the id of the reply it belongs to and is drawn under it.
 * - The list is an *inverted* FlatList, the usual chat trick: it renders
 *   bottom-up, so it starts at the newest message and stays pinned there as
 *   messages arrive, with no scrollToEnd. Its data is therefore newest first.
 * - Keyboard: KeyboardAvoidingView (react-native-keyboard-controller) pads
 *   the screen by however much the keyboard covers it. On iOS the screen runs
 *   under the translucent tab bar, so the input bar leaves room for it while
 *   the keyboard is down, and lets go of that room as the keyboard comes up
 *   (the keyboard covers the tab bar).
 * - A new chat (`new`) gets its id from the first reply; the URL is then
 *   updated, without reloading anything.
 *
 * The model is chosen on the server (AI_MODEL), so trying another one needs
 * no change here.
 */
export default function Chat() {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const { threadId: routeId, ask } = useLocalSearchParams<{ threadId: string; ask?: string }>()
  const readiness = useFatigueStore((s) => s.readinessScore)

  const isNew = routeId === NEW_THREAD
  const [threadId, setThreadId] = useState<string | null>(isNew ? null : routeId)
  const [messages, setMessages] = useState<Message[]>([])
  const [proposals, setProposals] = useState<AiProposal[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(!isNew)
  const [historyFailed, setHistoryFailed] = useState(false)
  const sentFirst = useRef(false)

  // The thread's history, once. Adopting the new id later must not refetch it.
  const historyFor = useRef(threadId)
  useEffect(() => {
    const id = historyFor.current
    if (!id) return
    aiService
      .getHistory(id)
      .then((data) => {
        setMessages(data.messages ?? [])
        // Undecided cards come back with the conversation
        setProposals(data.proposals ?? [])
      })
      .catch(() => setHistoryFailed(true))
      .finally(() => setLoadingHistory(false))
  }, [])

  const send = async (raw: string) => {
    const text = raw.trim()
    if (!text || sending) return
    const mine: Message = { id: `local-${Date.now()}`, sender: 'user', messageText: text, dateTime: new Date().toISOString() }
    setMessages((m) => [...m, mine])
    setInput('')
    setSending(true)
    try {
      const data = await aiService.sendMessage(text, threadId ?? undefined, threadId === null)
      if (threadId === null && data.threadId) {
        setThreadId(data.threadId)
        router.setParams({ threadId: data.threadId, ask: undefined })
      }
      const reply: Message = { id: `local-${Date.now()}-ai`, sender: 'assistant', messageText: data.reply, dateTime: new Date().toISOString() }
      setMessages((m) => [...m, reply])
      // The server binds a card to its reply only after answering, so new cards are stamped with this reply's id
      if (data.proposals?.length) {
        setProposals((p) => [...p, ...data.proposals.map((x) => ({ ...x, messageId: x.messageId ?? reply.id }))])
      }
      // The coach just read readiness fresh; the header shows the same moment
      void useFatigueStore.getState().fetchFatigue()
    } catch (err) {
      const e = err as { response?: { status?: number; data?: { error?: string } } }
      // 429 is the daily budget or the rate limit: the server says which
      const reason = !e.response
        ? t('common.offline')
        : e.response.status === 429 ? e.response.data?.error ?? t('ai.limitReached') : t('ai.error')
      setMessages((m) => [...m, { id: `local-${Date.now()}-err`, sender: 'assistant', messageText: reason, dateTime: new Date().toISOString() }])
      // Back in the box, so it can be sent again
      setInput((current) => current || text)
    } finally {
      setSending(false)
    }
  }

  // A quick question from the hub is sent as soon as the screen opens
  useEffect(() => {
    if (!loadingHistory && ask && !sentFirst.current) {
      sentFirst.current = true
      void send(ask)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when ready
  }, [loadingHistory, ask])

  const dropProposal = (id: string) => setProposals((p) => p.filter((x) => x.id !== id))

  // Each message, then its cards; cards whose message isn't loaded go last, so none is lost
  const rows: Row[] = []
  for (const message of messages) {
    rows.push({ kind: 'message', message })
    for (const proposal of proposals) if (proposal.messageId === message.id) rows.push({ kind: 'proposal', proposal })
  }
  for (const proposal of proposals) {
    if (!proposal.messageId || !messages.some((m) => m.id === proposal.messageId)) rows.push({ kind: 'proposal', proposal })
  }
  const empty = !loadingHistory && rows.length === 0 && !sending

  // The input bar's bottom room: the tab bar while the keyboard is down, a little gap once it's up
  const clearance = useTabBarClearance()
  const { progress } = useReanimatedKeyboardAnimation()
  const barStyle = useAnimatedStyle(() => ({
    paddingBottom: interpolate(progress.get(), [0, 1], [clearance, 8]),
  }))

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          headerTitle: () => (
            <View className="flex-row items-center gap-2.5">
              <CoachAvatar size={30} />
              <View>
                <Text className="text-base font-bold text-dark-100">{t('ai.title')}</Text>
                <Text className="text-[11px] text-dark-400">{t('ai.headerSub')}</Text>
              </View>
            </View>
          ),
          headerRight: () => (
            <View className="flex-row items-center gap-1.5 rounded-full border border-dark-600 bg-dark-800 px-3 py-1.5">
              <View className={`h-2 w-2 rounded-full ${readinessDot(readiness)}`} />
              <Text className="text-xs font-semibold text-dark-100">{readiness}%</Text>
            </View>
          ),
        }}
      />

      {loadingHistory ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.teal} />
        </View>
      ) : empty ? (
        // Outside the list: an inverted list would draw its empty state upside down
        <View className="flex-1 items-center justify-center px-8">
          <CoachAvatar size={64} />
          <Text className="mb-2 mt-4 text-lg font-bold text-dark-100">{historyFailed ? t('ai.error') : t('ai.emptyTitle')}</Text>
          {!historyFailed && <Text className="text-center text-sm text-dark-400">{t('ai.emptyBody')}</Text>}
        </View>
      ) : (
        <FlatList
          inverted
          data={[...rows].reverse()}
          keyExtractor={(row) => (row.kind === 'message' ? row.message.id : `p-${row.proposal.id}`)}
          renderItem={({ item }) =>
            item.kind === 'message'
              ? <MessageBubble message={item.message} intl={intl} />
              : <ProposalCard proposal={item.proposal} onResolved={dropProposal} />
          }
          // Inverted, so the "header" sits at the bottom: the typing dots under the last message
          ListHeaderComponent={sending ? <TypingBubble /> : undefined}
          contentContainerClassName="gap-4 px-4 py-4"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
        />
      )}

      <Animated.View style={barStyle} className="flex-row items-end gap-3 border-t border-dark-700 bg-dark-900 px-4 pt-3">
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={t('ai.placeholder')}
          placeholderTextColor={colors.neutral[400]}
          multiline
          maxLength={2000}
          className="max-h-32 min-h-11 flex-1 rounded-2xl border border-dark-600 bg-dark-800 px-4 py-3 text-[15px] text-dark-100"
        />
        <Pressable
          onPress={() => void send(input)}
          disabled={!input.trim() || sending}
          accessibilityRole="button"
          accessibilityLabel={t('ai.send')}
          className="h-11 w-11 items-center justify-center rounded-full bg-brand-teal active:opacity-80 disabled:opacity-40"
        >
          <SendIcon className="h-5 w-5 text-dark-900" />
        </Pressable>
      </Animated.View>
    </KeyboardAvoidingView>
  )
}
