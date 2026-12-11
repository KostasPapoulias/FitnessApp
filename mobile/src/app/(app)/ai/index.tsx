import { router, useFocusEffect } from 'expo-router'
import { ReactNode, useCallback, useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { CoachAvatar } from '../../../components/chat/CoachAvatar'
import {
  ChevronRightIcon, DumbbellIcon, FlameIcon, MessageIcon, MoonIcon, PlusIcon, TargetIcon, TrashIcon, TrendingUpIcon, ZapIcon,
} from '../../../components/icons'
import { Screen } from '../../../components/Screen'
import { MessageKey, useT } from '../../../i18n'
import { readinessTone } from '../../../lib/fatigueColors'
import { useTrainingFocus } from '../../../lib/trainingFocus'
import { aiService, Thread } from '../../../services/ai.service'
import { settingsService } from '../../../services/settings.service'
import { useFatigueStore } from '../../../store/useFatigueStore'

type Prompt = { icon: (c: string) => ReactNode; key: MessageKey }

/** Sent as the message itself, so it goes in the screen's language */
const PROMPTS: Prompt[] = [
  { icon: (c) => <DumbbellIcon className={c} />, key: 'ai.promptTrainToday' },
  { icon: (c) => <MoonIcon className={c} />, key: 'ai.promptRest' },
  { icon: (c) => <TrendingUpIcon className={c} />, key: 'ai.promptProgress' },
  { icon: (c) => <FlameIcon className={c} />, key: 'ai.promptRecovery' },
  { icon: (c) => <TargetIcon className={c} />, key: 'ai.promptFocusWorkout' },
  { icon: (c) => <ZapIcon className={c} />, key: 'ai.promptOvertraining' },
]

/** A weightlifter's: their lifts first, then recovery */
const LIFTING_PROMPTS: Prompt[] = [
  { icon: (c) => <DumbbellIcon className={c} />, key: 'ai.promptLiftToday' },
  { icon: (c) => <TrendingUpIcon className={c} />, key: 'ai.promptLiftTrend' },
  { icon: (c) => <TargetIcon className={c} />, key: 'ai.promptMisses' },
  { icon: (c) => <ZapIcon className={c} />, key: 'ai.promptPr' },
  { icon: (c) => <FlameIcon className={c} />, key: 'ai.promptRecovery' },
  { icon: (c) => <MoonIcon className={c} />, key: 'ai.promptRest' },
]

/**
 * The AI tab's first screen, ported from frontend/src/pages/AIChatHub.tsx:
 * what the coach can see (or that it can't, with AI consent off), quick
 * questions that open a chat already asking, New chat, and recent chats.
 * Everything is re-read when the tab comes into view, so a chat you just had
 * is at the top of the list.
 */
export default function AiHub() {
  const { t, tn, intl } = useT()
  const readiness = useFatigueStore((s) => s.readinessScore)
  const muscles = useFatigueStore((s) => s.muscles)
  const prompts = useTrainingFocus() === 'weightlifting' ? LIFTING_PROMPTS : PROMPTS
  const [threads, setThreads] = useState<Thread[] | null>(null)
  // When the list was read: "Today" / "2 days ago" are relative to it
  const [now, setNow] = useState(() => new Date())
  // Unknown until loaded, so the "coach knows your state" card never flashes for consent-off users
  const [consent, setConsent] = useState<boolean | undefined>(undefined)

  useFocusEffect(
    useCallback(() => {
      // Fresh, so the figures here match what the coach reads
      void useFatigueStore.getState().fetchFatigue()
      setNow(new Date())
      aiService.getThreads().then(setThreads).catch(() => setThreads((prev) => prev ?? []))
      settingsService.getSettings().then((s) => setConsent(s.aiConsentEnabled)).catch(() => {})
    }, []),
  )

  const startChat = (ask?: string) =>
    router.push({ pathname: '/ai/[threadId]', params: { threadId: 'new', ...(ask ? { ask } : {}) } })

  const remove = (thread: Thread) =>
    Alert.alert(t('ai.deleteChat'), thread.title ?? undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          // Gone from the list at once; back if the server refused
          const before = threads
          setThreads((list) => list?.filter((x) => x.id !== thread.id) ?? null)
          await aiService.deleteThread(thread.id).catch(() => setThreads(before))
        },
      },
    ])

  const when = (iso: string) => {
    // Calendar days, not 24-hour blocks: last night at 23:00 is "Yesterday" this morning
    const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000)
    if (days === 0) return t('ai.today')
    if (days === 1) return t('ai.yesterday')
    if (days < 7) return tn('ai.daysAgo', days)
    return new Date(iso).toLocaleDateString(intl, { month: 'short', day: 'numeric' })
  }

  const tired = muscles.filter((m) => m.status === 'high').slice(0, 3)

  return (
    <Screen scroll>
      <Text className="text-2xl font-bold text-dark-100">{t('ai.title')}</Text>
      <Text className="mb-5 mt-1 text-sm text-dark-400">{consent === false ? t('ai.subtitleGeneral') : t('ai.subtitleContext')}</Text>

      {consent === false ? (
        <View className="mb-5 rounded-card border border-dark-600 bg-dark-800 p-4">
          <Text className="mb-2 text-sm font-semibold text-dark-200">{t('ai.noDataTitle')}</Text>
          <Text className="mb-3 text-xs leading-relaxed text-dark-400">{t('ai.noDataBody')}</Text>
          <Pressable onPress={() => router.navigate('/profile')} hitSlop={8} accessibilityRole="link">
            <Text className="text-xs font-semibold text-brand-teal">{t('ai.turnOn')}</Text>
          </Pressable>
        </View>
      ) : (
        <View className="mb-5 rounded-card border border-brand-teal/30 bg-brand-teal/10 p-4">
          {/* The readiness figure keeps one line and the label gives way: the Greek label is much longer */}
          <View className="mb-3 flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-2">
              <CoachAvatar size={24} />
              <Text numberOfLines={1} className="flex-1 text-sm font-semibold text-brand-teal">{t('ai.knowsState')}</Text>
            </View>
            <Text className={`text-lg font-bold ${readinessTone(readiness)}`}>{t('ai.readyPct', { score: readiness })}</Text>
          </View>
          {tired.length > 0 ? (
            <>
              <Text className="mb-2 text-xs text-dark-400">{t('ai.highFatigue')}</Text>
              <View className="flex-row flex-wrap gap-2">
                {tired.map((m) => (
                  <View key={m.muscleId} className="flex-row items-center gap-1.5 rounded-full border border-brand-red/40 bg-brand-red/20 px-2 py-1">
                    <View className="h-1.5 w-1.5 rounded-full bg-brand-red" />
                    <Text className="text-xs text-brand-red">{m.muscleName} {Math.round(m.fatigueLevel)}%</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Text className="text-xs text-dark-400">{t('ai.allRecovered')}</Text>
          )}
        </View>
      )}

      <Text className="mb-3 text-xs uppercase tracking-wider text-dark-300">{t('ai.quickQuestions')}</Text>
      <View className="mb-5 flex-row flex-wrap" style={{ gap: 8 }}>
        {prompts.map((p) => (
          <Pressable
            key={p.key}
            onPress={() => startChat(t(p.key))}
            accessibilityRole="button"
            style={{ width: '48.6%' }}
            className="rounded-card border border-dark-600 bg-dark-800 p-3 active:border-brand-teal/50 active:bg-brand-teal/5"
          >
            <View className="mb-1.5">{p.icon('h-5 w-5 text-brand-teal')}</View>
            <Text className="text-xs leading-relaxed text-dark-200">{t(p.key)}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => startChat()} accessibilityRole="button"
        className="mb-6 flex-row items-center justify-center gap-2 rounded-btn bg-brand-teal py-4 active:opacity-80">
        <PlusIcon className="h-5 w-5 text-dark-900" />
        <Text className="text-base font-bold text-dark-900">{t('ai.newChat')}</Text>
      </Pressable>

      {threads && threads.length > 0 && (
        <>
          <Text className="mb-3 text-xs uppercase tracking-wider text-dark-300">{t('ai.recentChats')}</Text>
          <View className="gap-2">
            {threads.map((thread) => {
              const last = thread.messages[0]
              return (
                <Pressable
                  key={thread.id}
                  onPress={() => router.push({ pathname: '/ai/[threadId]', params: { threadId: thread.id } })}
                  onLongPress={() => remove(thread)}
                  accessibilityRole="button"
                  className="flex-row items-center gap-3 rounded-card border border-dark-600 bg-dark-800 p-4 active:opacity-70"
                >
                  <View className="h-10 w-10 items-center justify-center rounded-xl border border-brand-teal/20 bg-brand-teal/10">
                    <MessageIcon className="h-5 w-5 text-brand-teal" />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text numberOfLines={1} className="text-sm font-semibold text-dark-100">{thread.title ?? t('ai.untitled')}</Text>
                    {last && (
                      <Text numberOfLines={1} className="mt-0.5 text-xs text-dark-400">
                        {last.sender === 'user' ? t('ai.senderYou') : t('ai.senderAi')}{last.messageText}
                      </Text>
                    )}
                    <Text className="mt-1 text-xs text-dark-500">{when(thread.createdAt)} · {tn('ai.messages', thread._count.messages)}</Text>
                  </View>
                  <Pressable onPress={() => remove(thread)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('ai.deleteChat')}>
                    <TrashIcon className="h-4 w-4 text-dark-500" />
                  </Pressable>
                  <ChevronRightIcon className="h-4 w-4 text-dark-400" />
                </Pressable>
              )
            })}
          </View>
        </>
      )}

      {threads && threads.length === 0 && (
        <View className="items-center py-6">
          <Text className="text-sm text-dark-500">{t('ai.noChats')}</Text>
          <Text className="mt-1 text-xs text-dark-500">{t('ai.startAbove')}</Text>
        </View>
      )}
    </Screen>
  )
}
