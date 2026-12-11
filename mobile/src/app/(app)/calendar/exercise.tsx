import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useT } from '../../../i18n'
import { fmtTime, rpeColor } from '../../../lib/workout'
import { DaySet } from '../../../services/calendar.service'
import { useCalendarStore } from '../../../store/useCalendarStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * One exercise of the selected day, in a sheet (ported from the web's
 * ExerciseSetsSheet): the sets, or each cardio entry's distance, time and
 * pace, then the note.
 *
 * It gets `sessionId` and `index` in the URL and finds the exercise in the
 * store's day, so after a set is changed in the `set` sheet on top of it,
 * this one redraws with the new numbers. If the exercise is gone (its last
 * set was removed, or the day was deleted), the sheet closes itself.
 */
export default function ExerciseSheet() {
  const { t, tn, num, intl } = useT()
  const { sessionId, index } = useLocalSearchParams<{ sessionId: string; index: string }>()
  const exercise = useCalendarStore((s) => s.day?.sessions.find((x) => x.id === sessionId)?.exercises[Number(index)])

  useEffect(() => {
    if (!exercise) router.back()
  }, [exercise])
  if (!exercise) return null

  const cardio = exercise.sets.filter((s) => s.cardio)
  const isCardio = cardio.length > 0
  const km = cardio.reduce((sum, s) => sum + (s.cardio?.distance ?? 0), 0)
  const sec = cardio.reduce((sum, s) => sum + (s.cardio?.time ?? 0), 0)
  const volume = exercise.sets.reduce((sum, s) => sum + (s.strength ? s.strength.reps * s.strength.weight : 0), 0)
  const openSet = (set: DaySet) =>
    router.push({ pathname: '/calendar/set', params: { sessionId, index, setId: set.id } })

  return (
    <KeyboardAwareScrollView contentContainerClassName="px-5 pb-10 pt-6" keyboardShouldPersistTaps="handled" bottomOffset={24}>
      <Text className="text-lg font-bold text-dark-100">{exercise.name}</Text>
      <Text className="mb-3 mt-0.5 text-xs text-dark-400">
        {isCardio
          ? `${num(km, 2)} km · ${fmtTime(sec)}${km > 0 && sec > 0 ? ` · ${fmtTime(sec / km)} /km` : ''}`
          : `${tn('calendar.sets', exercise.sets.length)}${volume > 0 ? ` · ${Math.round(volume).toLocaleString(intl)} kg` : ''}`}
      </Text>
      <Text className="mb-3 text-[11px] text-dark-400">{t('sets.tapToCorrectMobile')}{t('sets.rebuilt')}</Text>

      {isCardio ? (
        <View className="gap-2">
          {cardio.map((s) => {
            // The stored pace (from unrounded metres) when there is one
            const pace = s.run?.avgPaceSec ?? (s.cardio?.distance && s.cardio.time ? s.cardio.time / s.cardio.distance : 0)
            const stats = [
              { v: num(s.cardio?.distance ?? 0, 2), u: 'km' },
              { v: fmtTime(s.cardio?.time ?? 0), u: t('sets.statTime') },
              { v: fmtTime(pace), u: t('sets.statAvgKm') },
              ...(s.run?.elevationGainM ? [{ v: String(s.run.elevationGainM), u: t('sets.statClimb') }] : []),
            ]
            return (
              <Pressable key={s.id} onPress={() => openSet(s)} accessibilityRole="button"
                className="flex-row rounded-btn border border-dark-600 bg-dark-700 px-3.5 py-3 active:opacity-70">
                {stats.map((stat) => (
                  <View key={stat.u} className="flex-1 items-center">
                    <Text className="text-[15px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{stat.v}</Text>
                    <Text className="mt-0.5 text-[10px] text-dark-400">{stat.u}</Text>
                  </View>
                ))}
              </Pressable>
            )
          })}
        </View>
      ) : (
        <View className="gap-1">
          <View className="flex-row gap-1 pb-1">
            {(['sets.colSet', 'sets.colReps', 'sets.colWeight', 'sets.colRpe'] as const).map((k) => (
              <Text key={k} className="flex-1 text-center text-xs uppercase text-dark-400">{t(k)}</Text>
            ))}
          </View>
          {exercise.sets.map((s) => {
            const reps = s.strength?.reps ?? s.calisthenics?.reps
            const weight = s.strength?.weight
              ? `${num(s.strength.weight)} kg`
              : s.calisthenics?.addedWeight ? `${s.calisthenics.addedWeight > 0 ? '+' : ''}${num(s.calisthenics.addedWeight)} kg` : '—'
            return (
              <Pressable key={s.id} onPress={() => openSet(s)} accessibilityRole="button" className="flex-row gap-1 active:opacity-60">
                {[
                  <Text key="n" className="text-xs font-semibold text-dark-300">{s.setNumber}</Text>,
                  <Text key="r" className="text-xs text-dark-100">{reps ?? '—'}</Text>,
                  <Text key="w" className="text-xs text-dark-100">{weight}</Text>,
                  <Text key="p" className="text-xs font-semibold" style={s.rpe ? { color: rpeColor(s.rpe) } : undefined}>
                    {s.rpe ? num(s.rpe) : '—'}
                  </Text>,
                ].map((cell, i) => (
                  <View key={i} className="flex-1 items-center rounded-lg bg-dark-700 py-2.5">{cell}</View>
                ))}
              </Pressable>
            )
          })}
        </View>
      )}

      <NoteEditor sessionId={sessionId} workoutExerciseId={exercise.workoutExerciseId} value={exercise.notes ?? ''} />
    </KeyboardAwareScrollView>
  )
}

/** The exercise's note. Notes aren't a fatigue input, so they can change any time; Save appears once edited. */
function NoteEditor({ sessionId, workoutExerciseId, value }: { sessionId: string; workoutExerciseId: string; value: string }) {
  const { t } = useT()
  const colors = useThemeColors()
  const [draft, setDraft] = useState(value)
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle')
  const changed = draft.trim() !== value.trim()

  const save = async () => {
    setStatus('saving')
    try {
      await useCalendarStore.getState().saveNotes(sessionId, workoutExerciseId, draft)
      setStatus('idle')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <View className="mt-5">
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-xs text-dark-300">{t('calendar.note')}</Text>
        {status === 'failed' && <Text className="text-[11px] text-brand-yellow">{t('note.notSynced')}</Text>}
      </View>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        multiline
        maxLength={2000}
        placeholder={t('note.placeholder')}
        placeholderTextColor={colors.neutral[500]}
        className="min-h-[72px] rounded-btn border border-dark-600 bg-dark-700 px-3.5 py-3 text-sm text-dark-100"
        style={{ textAlignVertical: 'top' }}
      />
      {changed && (
        <Pressable onPress={save} disabled={status === 'saving'} accessibilityRole="button"
          className="mt-2 items-center rounded-btn bg-brand-teal py-3 active:opacity-80 disabled:opacity-50">
          <Text className="text-sm font-bold text-dark-900">{status === 'saving' ? t('common.saving') : t('common.save')}</Text>
        </Pressable>
      )}
    </View>
  )
}
