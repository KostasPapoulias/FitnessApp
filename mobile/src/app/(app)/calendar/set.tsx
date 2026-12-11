import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { NumberField, num, within } from '../../../components/forms/Fields'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { DaySet } from '../../../services/calendar.service'
import { useCalendarStore } from '../../../store/useCalendarStore'

/** The server's bounds (backend/src/lib/validate.ts) */
const LIMITS = {
  reps: { min: 0, max: 1000 },
  weight: { min: 0, max: 1000 },
  added: { min: -500, max: 500 },
  distance: { min: 0, max: 1000 },
  time: { min: 0, max: 86_400 },
  rpe: { min: 1, max: 10 },
}

/**
 * Correct or remove one logged set (the web's SetEditSheet). The server
 * re-scores the session and rebuilds fatigue, which the sheet says; the
 * store then re-reads the day, so the exercise sheet underneath updates.
 * Empty fields mean "leave it", except RPE, where empty clears it.
 */
export default function SetSheet() {
  const { sessionId, index, setId } = useLocalSearchParams<{ sessionId: string; index: string; setId: string }>()
  const exercise = useCalendarStore((s) => s.day?.sessions.find((x) => x.id === sessionId)?.exercises[Number(index)])
  const set = exercise?.sets.find((s) => s.id === setId)
  // Read once: after a save the sheet closes, so it never needs fresh values
  return set && exercise ? <SetForm set={set} exerciseName={exercise.name} /> : null
}

function SetForm({ set, exerciseName }: { set: DaySet; exerciseName: string }) {
  const { t } = useT()
  const { strength, calisthenics, cardio } = set
  const str = (v: number | null | undefined) => (v == null ? '' : String(v))
  const [reps, setReps] = useState(str(strength?.reps ?? calisthenics?.reps))
  const [weight, setWeight] = useState(str(strength?.weight ?? calisthenics?.addedWeight))
  const [distance, setDistance] = useState(str(cardio?.distance))
  const [time, setTime] = useState(str(cardio?.time))
  const [rpe, setRpe] = useState(str(set.rpe))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Only fields this kind of set has, and only filled ones
  const fields: [string, { min: number; max: number }][] = [
    ...(strength || calisthenics ? [[reps, LIMITS.reps], [weight, calisthenics ? LIMITS.added : LIMITS.weight]] as [string, { min: number; max: number }][] : []),
    ...(cardio ? [[distance, LIMITS.distance], [time, LIMITS.time]] as [string, { min: number; max: number }][] : []),
    [rpe, LIMITS.rpe],
  ]
  const valid = fields.every(([v, lim]) => v.trim() === '' || within(num(v), lim))
  const opt = (v: string) => num(v) ?? undefined

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await useCalendarStore.getState().updateSet(set.id, {
        ...(strength ? { reps: opt(reps), weight: opt(weight) } : {}),
        ...(calisthenics ? { reps: opt(reps), addedWeight: opt(weight) } : {}),
        ...(cardio ? { distance: opt(distance), time: opt(time) } : {}),
        rpe: num(rpe),
      })
      router.back()
    } catch (err) {
      setError(apiErrorMessage(err, t('setEdit.saveFailed'), t('common.offline')))
      setBusy(false)
    }
  }

  const remove = () =>
    Alert.alert(t('calendar.removeSetTitle', { number: set.setNumber }), t('calendar.removeSetBody', { exercise: exerciseName }), [
      { text: t('common.keepIt'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true)
          setError(null)
          try {
            await useCalendarStore.getState().deleteSet(set.id)
            router.back()
          } catch (err) {
            setError(apiErrorMessage(err, t('calendar.removeSetFailed'), t('common.offline')))
            setBusy(false)
          }
        },
      },
    ])

  return (
    <View className="px-5 pb-8 pt-6">
      <View className="mb-1 flex-row items-baseline justify-between">
        <Text className="text-lg font-bold text-dark-100">{t('setEdit.title', { number: set.setNumber })}</Text>
        <Text numberOfLines={1} className="ml-3 flex-1 text-right text-xs text-dark-400">{exerciseName}</Text>
      </View>
      <Text className="mb-4 text-xs leading-relaxed text-dark-400">{t('setEdit.body')}</Text>

      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
        {(strength || calisthenics) && (
          <>
            <Row><NumberField label={t('sets.colReps')} value={reps} onChange={setReps} placeholder="0" limits={LIMITS.reps} /></Row>
            <Row>
              <NumberField
                label={t(calisthenics ? 'setEdit.addedKg' : 'setEdit.weightKg')}
                value={weight} onChange={setWeight} placeholder="0" decimal
                limits={calisthenics ? LIMITS.added : LIMITS.weight}
              />
            </Row>
          </>
        )}
        {cardio && (
          <>
            <Row><NumberField label={t('setEdit.distanceKm')} value={distance} onChange={setDistance} placeholder="0" decimal limits={LIMITS.distance} /></Row>
            <Row><NumberField label={t('setEdit.timeSec')} value={time} onChange={setTime} placeholder="0" limits={LIMITS.time} /></Row>
          </>
        )}
        <Row><NumberField label={t('sets.colRpe')} value={rpe} onChange={setRpe} placeholder="1–10" decimal limits={LIMITS.rpe} /></Row>
      </View>

      {error && <Text className="mt-3 text-xs text-brand-red">{error}</Text>}

      <View className="mt-5 flex-row gap-3">
        <Pressable onPress={remove} disabled={busy} accessibilityRole="button"
          className="items-center justify-center rounded-btn border border-brand-red/50 px-4 py-3 active:opacity-70 disabled:opacity-40">
          <Text className="text-sm font-bold text-brand-red">{t('common.delete')}</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} disabled={busy} accessibilityRole="button"
          className="flex-1 items-center justify-center rounded-btn border border-dark-600 bg-dark-700 py-3 active:opacity-70 disabled:opacity-40">
          <Text className="text-sm font-bold text-dark-200">{t('common.cancel')}</Text>
        </Pressable>
        <Pressable onPress={save} disabled={busy || !valid} accessibilityRole="button"
          className="flex-1 items-center justify-center rounded-btn bg-brand-teal py-3 active:opacity-80 disabled:opacity-40">
          <Text className="text-sm font-bold text-dark-900">{busy ? t('common.saving') : t('common.save')}</Text>
        </Pressable>
      </View>
    </View>
  )
}

/** Two fields per line */
const Row = ({ children }: { children: React.ReactNode }) => <View style={{ width: '47%' }}>{children}</View>
