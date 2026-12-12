import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Alert, Pressable, Switch, Text, View } from 'react-native'
import { Button } from '../../../components/Button'
import { ModalityIcon, VibrateIcon } from '../../../components/icons'
import { Screen } from '../../../components/Screen'
import { MessageKey, useT } from '../../../i18n'
import { FOCUS_MODALITY, useTrainingFocus } from '../../../lib/trainingFocus'
import { liftName } from '../../../lib/weightlifting'
import { ActiveSession, workoutService } from '../../../services/workout.service'
import { useSessionPrefsStore } from '../../../store/useSessionPrefsStore'
import { useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * `api` is the server's modality name (never translated); the rest are
 * dictionary keys. `next` is where the button goes; types without one aren't
 * ported yet.
 */
const MODALITIES: { api: string; label: MessageKey; desc: MessageKey; cta?: MessageKey; next?: '/workout/browse' | '/workout/lifts' | '/workout/wod' }[] = [
  { api: 'Strength', label: 'modality.strength', desc: 'modality.strengthDesc', cta: 'modality.strengthCta', next: '/workout/browse' },
  {
    api: 'Weightlifting', label: 'modality.weightlifting', desc: 'modality.weightliftingDesc',
    cta: 'modality.weightliftingCta', next: '/workout/lifts',
  },
  { api: 'Calisthenics', label: 'modality.calisthenics', desc: 'modality.calisthenicsDesc' },
  { api: 'Cardio', label: 'modality.cardio', desc: 'modality.cardioDesc' },
  { api: 'Mobility', label: 'modality.mobility', desc: 'modality.mobilityDesc' },
  { api: 'WOD', label: 'modality.wod', desc: 'modality.wodDesc', cta: 'modality.wodCta', next: '/workout/wod' },
]

/**
 * Start: what kind of training, the workout preferences, and (first) any
 * workout that was started and never finished.
 *
 * Strength, weightlifting and WODs are wired up on mobile so far; the other types
 * are listed so the screen already has its final shape, marked "Soon".
 *
 * Your training focus (lib/trainingFocus.ts) comes first and is selected
 * when you arrive, as long as it's available on mobile.
 */
export default function StartWorkout() {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const haptic = useSessionPrefsStore((s) => s.haptic)
  const setHaptic = useSessionPrefsStore((s) => s.setHaptic)
  const liveSessionId = useWorkoutStore((s) => s.sessionId)
  // The focus's type, if mobile has it yet; otherwise Strength
  const focus = useTrainingFocus()
  const preferred = MODALITIES.find((m) => m.api === FOCUS_MODALITY[focus] && m.next)?.api ?? 'Strength'
  const modalities = [...MODALITIES].sort((a, b) => Number(b.api === preferred) - Number(a.api === preferred))
  const [selected, setSelected] = useState(preferred)
  // The focus changed in Profile: select its type (state that follows a value
  // is adjusted while rendering, not in an effect)
  const [selectedFor, setSelectedFor] = useState(preferred)
  if (selectedFor !== preferred) {
    setSelectedFor(preferred)
    setSelected(preferred)
  }
  const chosen = MODALITIES.find((m) => m.api === selected) ?? MODALITIES[0]

  const today = new Date().toLocaleDateString(intl, { weekday: 'long', month: 'long', day: 'numeric' })

  const browse = () => {
    if (!chosen.next) return
    // A fresh pick every time (like the web): leftovers from an abandoned plan are dropped
    useWorkoutStore.getState().reset()
    router.push(chosen.next)
  }

  return (
    <Screen scroll>
      <Text className="text-[27px] font-extrabold text-dark-100">{t('start.title')}</Text>
      <Text className="mb-5 mt-1 text-[13px] text-dark-300">{today}</Text>

      <UnfinishedStrip />

      <Eyebrow>{t('start.chooseTraining')}</Eyebrow>
      <View className="mb-3 gap-2.5">
        {modalities.map((m) => (
          <Pressable
            key={m.api}
            onPress={() => setSelected(m.api)}
            disabled={!m.next}
            accessibilityRole="radio"
            accessibilityState={{ selected: m.api === selected, disabled: !m.next }}
            className={`flex-row items-center gap-3 rounded-card border bg-dark-800 px-3.5 py-3 active:opacity-80 ${
              m.api === selected ? 'border-brand-teal' : m.next ? 'border-dark-600' : 'border-dark-600 opacity-50'
            }`}
          >
            <View className="h-[42px] w-[42px] items-center justify-center rounded-[11px] bg-brand-teal/10">
              <ModalityIcon modality={m.api} className="h-[22px] w-[22px] text-brand-teal" />
            </View>
            <View className="flex-1">
              <Text className="text-[15px] font-bold text-dark-100">{t(m.label)}</Text>
              <Text className="mt-px text-xs text-dark-300">{t(m.desc)}</Text>
            </View>
            {!m.next ? (
              <Text className="rounded-badge bg-dark-700 px-2 py-1 text-[10px] font-bold text-dark-300">
                {t('start.soon')}
              </Text>
            ) : m.api === selected ? (
              <View className="h-6 w-6 items-center justify-center rounded-full bg-brand-teal">
                <Text className="text-xs font-extrabold text-black">✓</Text>
              </View>
            ) : (
              <View className="h-6 w-6 rounded-full border-[1.5px] border-dark-500" />
            )}
          </Pressable>
        ))}
      </View>
      <Text className="mb-6 text-xs leading-relaxed text-dark-400">{t('start.strengthOnly')}</Text>

      <Eyebrow>{t('start.smartFeatures')}</Eyebrow>
      <View className="mb-6 flex-row items-center gap-3 rounded-card border border-dark-600 bg-dark-800 px-4 py-3.5">
        <VibrateIcon className="h-5 w-5 text-brand-teal" />
        <View className="flex-1">
          <Text className="text-sm font-semibold text-dark-100">{t('start.haptic')}</Text>
          <Text className="text-xs text-dark-300">{t('start.hapticSub')}</Text>
        </View>
        {/* The native switch; only its colours are themed */}
        <Switch
          value={haptic}
          onValueChange={setHaptic}
          trackColor={{ true: colors.teal, false: colors.neutral[600] }}
        />
      </View>

      {/* While a workout is live the strip above is the way back to it */}
      {!liveSessionId && chosen.cta && <Button label={t(chosen.cta)} onPress={browse} />}
    </Screen>
  )
}

function Eyebrow({ children }: { children: string }) {
  return <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{children}</Text>
}

/**
 * The unfinished workout, if there is one.
 * - Started on this phone: shown from the store straight away (works offline),
 *   and Resume goes back to it with every set intact.
 * - Started elsewhere (the web app): this phone doesn't have its plan, so it
 *   can only be discarded here.
 * The server is asked each time the tab comes into view (useFocusEffect):
 * the session may have been finished or discarded meanwhile.
 */
function UnfinishedStrip() {
  const { t, tn, intl } = useT()
  const localId = useWorkoutStore((s) => s.sessionId)
  const localStartedAt = useWorkoutStore((s) => s.sessionStartedAt)
  const localSets = useWorkoutStore((s) => s.completedSets.length)
  const localNames = useWorkoutStore((s) => s.selectedExercises)
  const [remote, setRemote] = useState<ActiveSession | null>(null)
  const [busy, setBusy] = useState(false)

  useFocusEffect(
    useCallback(() => {
      let cancelled = false
      workoutService
        .getActiveSession()
        .then((session) => {
          if (cancelled) return
          // The server no longer has this phone's session open (finished on
          // another device, or swept as abandoned): drop the local copy
          if (localId && session?.id !== localId) useWorkoutStore.getState().reset()
          setRemote(session)
        })
        // Offline or failed: keep showing what the phone knows
        .catch(() => {})
      return () => {
        cancelled = true
      }
    }, [localId]),
  )

  // This phone's session wins; otherwise whatever the server reported
  const active: ActiveSession | null =
    localId && localStartedAt
      ? {
          id: localId,
          dateTime: new Date(localStartedAt).toISOString(),
          setCount: localSets,
          exerciseNames: localNames.filter((se) => !se.skipped).map((se) => liftName(se.exercise)),
        }
      : remote
  if (!active) return null
  const isLocal = active.id === localId

  const discard = () =>
    Alert.alert(t('start.discardTitle'), t('start.discardBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('start.discard'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true)
          try {
            await useWorkoutStore.getState().discardSession(active.id)
            setRemote(null)
          } catch {
            Alert.alert(t('common.saveError'))
          } finally {
            setBusy(false)
          }
        },
      },
    ])

  const names = active.exerciseNames
  const summary =
    names.length > 0
      ? names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '')
      : t('start.nothingLogged')
  const time = new Date(active.dateTime).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })

  return (
    <View className="mb-5 rounded-card border border-brand-yellow/40 bg-brand-yellow/10 px-4 py-3.5">
      <Text className="text-[10px] font-bold tracking-wider text-brand-yellow">{t('start.unfinished')}</Text>
      <Text className="mt-0.5 text-sm font-bold text-dark-100">
        {t('start.startedAt', { time })} · {tn('calendar.sets', active.setCount)}
      </Text>
      <Text className="mt-0.5 text-xs text-dark-300">{summary}</Text>
      {!isLocal && <Text className="mt-1.5 text-xs text-dark-400">{t('start.unfinishedElsewhere')}</Text>}

      <View className="mt-3 flex-row gap-2">
        {isLocal && (
          <Pressable
            onPress={() => router.push('/workout/active')}
            disabled={busy}
            className="flex-1 items-center rounded-btn bg-brand-yellow py-2.5 active:opacity-80"
          >
            <Text className="text-[13px] font-extrabold text-black">{t('start.resume')}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={discard}
          disabled={busy}
          className={`items-center rounded-btn border border-dark-600 bg-dark-800 px-4 py-2.5 active:opacity-70 ${isLocal ? '' : 'flex-1'} ${busy ? 'opacity-40' : ''}`}
        >
          <Text className="text-[13px] font-bold text-dark-200">{busy ? '…' : t('start.discard')}</Text>
        </Pressable>
      </View>
    </View>
  )
}
