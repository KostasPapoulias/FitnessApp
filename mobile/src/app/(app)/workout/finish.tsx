import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AlertTriangleIcon, ModalityIcon, TrophyIcon } from '../../../components/icons'
import { useT } from '../../../i18n'
import { FinishSnapshot, fmtTime, snapshotVolume, summariseSession } from '../../../lib/workout'
import { FinishResult } from '../../../services/workout.service'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/** Read the summary from the store, BEFORE finishing clears it. */
function takeSnapshot(): FinishSnapshot | null {
  const s = useWorkoutStore.getState()
  if (!s.sessionId) return null
  const elapsed = s.sessionStartedAt ? Math.round((Date.now() - s.sessionStartedAt) / 1000) : 0
  return summariseSession(s.selectedExercises, s.completedSets, elapsed)
}

/**
 * Strength step 5: save the session and show how it went.
 *
 * This screen owns the finish request (the live screen only navigates here),
 * so there's no "End" button left to press twice. On failure the session is
 * still in the store, so "Try again" just calls finishSession() again.
 */
export default function Finish() {
  const translation = useT()
  const { t, tn } = translation
  const insets = useSafeAreaInsets()
  const { teal } = useThemeColors()

  // useState's initializer runs once, on the first render: the snapshot is
  // taken while the store still holds the workout
  const [snapshot] = useState(takeSnapshot)
  // Also captured before finishing clears them
  const [prs] = useState(() => useWorkoutStore.getState().sessionPrs)
  const [result, setResult] = useState<FinishResult | null>(null)
  const [saving, setSaving] = useState(snapshot != null)
  const [failed, setFailed] = useState(false)
  const started = useRef(false)

  const save = () => {
    if (started.current) return
    started.current = true
    setSaving(true)
    setFailed(false)
    useWorkoutStore
      .getState()
      .finishSession()
      .then((res) => {
        setResult(res)
        // Home's body map should show this workout's fatigue straight away
        void useFatigueStore.getState().fetchFatigue()
      })
      .catch(() => {
        started.current = false
        setFailed(true)
      })
      .finally(() => setSaving(false))
  }

  useEffect(() => {
    // Arrived with no workout (e.g. reopened after finishing): nothing to show
    if (!snapshot) router.replace('/workout')
    else save()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!snapshot) return null

  if (saving) {
    return (
      <View className="flex-1 items-center justify-center bg-dark-900">
        <ActivityIndicator size="large" color={teal} />
        <Text className="mt-4 font-semibold text-dark-100">{t('finish.saving')}</Text>
        <Text className="mt-1 text-xs text-dark-300">
          {tn('calendar.sets', snapshot.setsLogged)} · {fmtTime(snapshot.elapsed)}
        </Text>
      </View>
    )
  }

  // The server's numbers when it answered, the phone's own otherwise
  const duration = result?.duration ?? snapshot.elapsed
  const volume = result?.totalVolume ?? snapshotVolume(snapshot)
  const muscles = result?.musclesAffected?.map((m) => m.muscleName) ?? snapshot.muscles
  const stats = [
    { value: fmtTime(duration), label: t('finish.statDuration') },
    { value: String(snapshot.setsLogged), label: t('finish.statSets') },
    volume > 0
      ? { value: volume >= 1000 ? `${Math.round(volume / 100) / 10}k` : String(Math.round(volume)), label: t('finish.statVolume') }
      : result
        ? { value: String(result.systemicLoad), label: t('finish.statLoad') }
        : null,
  ].filter((s) => s != null)

  return (
    <ScrollView
      className="flex-1 bg-dark-900"
      contentContainerClassName="px-5"
      contentContainerStyle={{ paddingTop: insets.top + 40, paddingBottom: insets.bottom + 100 }}
    >
      <View className="items-center">
        <TrophyIcon className="h-14 w-14 text-brand-teal" />
        <Text className="mt-3 text-[26px] font-extrabold text-dark-100">{t('finish.title')}</Text>
        <Text className="mt-1 text-sm text-dark-300">{t('finish.subtitle')}</Text>
      </View>

      {failed && (
        <View className="mt-4 gap-2.5 rounded-card border border-brand-red/40 bg-brand-red/10 px-4 py-3.5">
          <View className="flex-row gap-2.5">
            <AlertTriangleIcon className="h-4 w-4 text-brand-red" />
            <Text className="flex-1 text-[13px] leading-snug text-dark-100">{t('finish.saveError')}</Text>
          </View>
          <Pressable onPress={save} className="items-center rounded-btn bg-brand-teal py-2.5 active:opacity-80">
            <Text className="text-[13px] font-bold text-black">{t('common.tryAgain')}</Text>
          </Pressable>
        </View>
      )}

      <View className="mt-6 flex-row gap-2.5">
        {stats.map((s) => (
          <View key={s.label} className="flex-1 items-center rounded-card border border-dark-600 bg-dark-800 px-1.5 py-4">
            <Text className="text-xl font-extrabold text-dark-100">{s.value}</Text>
            <Text className="mt-1 text-[11px] text-dark-300">{s.label}</Text>
          </View>
        ))}
      </View>

      {/* PRs first: they're the headline of the day */}
      {prs.length > 0 && (
        <>
          <Text className="mb-2 mt-5 text-[11px] font-bold tracking-[1.4px] text-brand-yellow">{t('wl.newRecords')}</Text>
          <View className="gap-2">
            {prs.map((p) => (
              <View
                key={`${p.exerciseId}#${p.start}#${p.receive}#${p.reps}`}
                className="flex-row items-center gap-3 rounded-card border border-brand-yellow/40 bg-brand-yellow/10 px-4 py-3"
              >
                <TrophyIcon className="h-5 w-5 text-brand-yellow" />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-dark-100">
                    {t('wl.prLine', { lift: p.exerciseName, reps: p.reps, kg: p.weight })}
                  </Text>
                  <Text className="text-xs text-dark-300">
                    {p.previous != null ? t('wl.prBeat', { kg: p.previous }) : t('wl.firstRecord')}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}

      {muscles.length > 0 && (
        <>
          <Text className="mb-2 mt-5 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('finish.musclesWorked')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {muscles.map((m) => (
              <Text key={m} className="rounded-full border border-dark-600 bg-dark-800 px-3 py-1.5 text-xs text-dark-200">
                {m}
              </Text>
            ))}
          </View>
        </>
      )}

      <View className="mt-5 gap-2.5">
        {snapshot.exercises.map((e, i) => (
          <View key={i} className="flex-row items-center gap-3 rounded-card border border-dark-600 bg-dark-800 px-4 py-3.5">
            <ModalityIcon modality={e.modality} className="h-5 w-5 text-brand-teal" />
            <View className="min-w-0 flex-1">
              <Text numberOfLines={1} className="text-[14.5px] font-bold text-dark-100">{e.name}</Text>
              <Text className="mt-0.5 text-xs text-dark-300">
                {tn('calendar.sets', e.count)}
                {e.topWeight > 0 ? ` · ${t('finish.topSet', { kg: e.topWeight, reps: e.topReps })}` : ''}
              </Text>
            </View>
            <Text className="text-base text-brand-green">✓</Text>
          </View>
        ))}
      </View>

      <Pressable
        // Even after a failed save: the workout stays on the phone and Start offers to resume it
        onPress={() => router.dismissAll()}
        className="mt-6 items-center rounded-card bg-brand-teal py-[17px] active:opacity-80"
      >
        <Text className="text-base font-extrabold text-black">{t('common.done')}</Text>
      </Pressable>
    </ScrollView>
  )
}
