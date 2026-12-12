import DateTimePicker from '@react-native-community/datetimepicker'
import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, Pressable, Switch, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '../../../components/Button'
import { TrophyIcon } from '../../../components/icons'
import { FeelPicker, Segmented } from '../../../components/lifting/bits'
import { FormatTag, MiniNumber, scoreText, SectionTitle, specLine } from '../../../components/wod/bits'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { localDay, sessionDateTime } from '../../../lib/liftLog'
import type { Feel } from '../../../lib/weightlifting'
import { blankScore, clockText, liveScore, parseClock, ScoreDraft } from '../../../lib/wod'
import { LoggedWod, wodService } from '../../../services/wod.service'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { useWodStore } from '../../../store/useWodStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The score, after a live run or for a WOD done without the app:
 *   - For time: the time, or (capped) the rounds + reps reached
 *   - AMRAP: rounds + reps
 *   - EMOM / intervals: intervals completed; Death By: intervals + reps in the failed one
 * plus how it felt (the lifting log's five feels), Rx or scaled, and notes.
 * A logged one also says which day and how long it took.
 *
 * A live run fills in what the clock knows (lib/wod.ts liveScore). Saving
 * is one call: the server writes a finished session with the work per
 * movement (for fatigue) and the score, and says whether it's a new best.
 */
export default function WodResult() {
  const { t } = useT()
  const insets = useSafeAreaInsets()
  const colors = useThemeColors()
  const draft = useWodStore((s) => s.draft)
  const live = useWodStore((s) => s.live)
  const ran = live?.endedAt ? { ...live, endedAt: live.endedAt } : null

  // The form starts from the clock (live) or from the plan (logged)
  const [score, setScore] = useState<ScoreDraft>(() =>
    draft ? (ran ? liveScore(draft.spec, ran) : blankScore(draft.spec)) : blankScore({ format: 'amrap', movements: [] }),
  )
  const [timeText, setTimeText] = useState(() => (score.timeSec ? clockText(score.timeSec) : ''))
  const [durationText, setDurationText] = useState(() => (score.durationSec ? clockText(score.durationSec) : ''))
  // A benchmark that was changed isn't Rx
  const [scaled, setScaled] = useState(!!draft?.benchmark && !!draft.edited)
  const [feel, setFeel] = useState<Feel | null>(null)
  const [notes, setNotes] = useState('')
  const [day, setDay] = useState(() => localDay(new Date()))
  const [keep, setKeep] = useState(() => !!draft?.name.trim())
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<LoggedWod | null>(null)

  if (saved) return <Saved logged={saved} />
  if (!draft) return null
  const { spec } = draft
  const fortime = spec.format === 'fortime'
  const patch = (p: Partial<ScoreDraft>) => setScore((s) => ({ ...s, ...p }))

  // What's needed before it can be saved
  const timeSec = parseClock(timeText)
  const durationSec = fortime && score.finished ? timeSec : ran ? score.durationSec : parseClock(durationText)
  const scoreOk = fortime && score.finished ? timeSec != null : score.rounds != null
  const canSave = scoreOk && durationSec != null && !saving

  const save = async () => {
    if (!canSave || durationSec == null) return
    setSaving(true)
    try {
      const logged = await wodService.logResult({
        wodId: draft.wodId ?? null,
        benchmark: draft.benchmark ?? null,
        name: draft.name.trim() || specLine(spec, t),
        spec,
        mode: ran ? 'live' : 'logged',
        dateTime: ran ? new Date(ran.startAt).toISOString() : sessionDateTime(day, new Date()),
        durationSec,
        timeSec: fortime && score.finished ? timeSec : null,
        rounds: fortime && score.finished ? null : score.rounds,
        reps: fortime && score.finished ? null : score.reps,
        finished: fortime ? score.finished : undefined,
        scaled,
        feel,
        notes: notes.trim() || null,
        save: !draft.wodId && !draft.benchmark && keep,
        source: draft.source,
      })
      // The work is in: fatigue changes; the library has a new result
      void useFatigueStore.getState().fetchFatigue()
      void useWodStore.getState().loadLibrary()
      useWodStore.getState().done()
      setSaved(logged)
    } catch (e) {
      Alert.alert(apiErrorMessage(e, t('wod.saveFailed'), t('common.offline')))
    } finally {
      setSaving(false)
    }
  }

  const intervals = spec.format === 'emom' || spec.format === 'intervals'

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen options={{ title: ran ? t('wod.yourScore') : t('wod.logResult') }} />
      <KeyboardAwareScrollView className="flex-1" contentContainerClassName="px-5 pb-8 pt-3" keyboardShouldPersistTaps="handled" bottomOffset={24}>
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-lg font-bold text-dark-100" numberOfLines={1}>{draft.name || specLine(spec, t)}</Text>
          <FormatTag format={spec.format} />
        </View>
        <Text className="mt-0.5 text-xs text-dark-400">{specLine(spec, t)}</Text>
        {ran && (
          <Text className="mt-1 text-xs text-dark-300">{t('wod.ranFor', { time: clockText(score.durationSec) })}</Text>
        )}

        <SectionTitle>{t('wod.score')}</SectionTitle>
        <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
          {fortime && (
            <View className="mb-3">
              <Segmented
                options={['finished', 'capped'] as const}
                value={score.finished ? 'finished' : 'capped'}
                onChange={(v) => patch({ finished: v === 'finished' })}
                label={(v) => (v === 'finished' ? t('wod.finished') : t('wod.capped'))}
              />
            </View>
          )}
          {fortime && score.finished ? (
            <ClockField label={t('wod.time')} value={timeText} onChange={setTimeText} big />
          ) : (
            <View className="flex-row gap-2">
              <MiniNumber
                label={intervals || spec.format === 'deathby' ? t('wod.intervalsDone') : t('wod.rounds')}
                value={score.rounds}
                onChange={(rounds) => patch({ rounds })}
              />
              {spec.format !== 'emom' && (
                <MiniNumber label={spec.format === 'intervals' ? t('wod.repsTotal') : t('wod.extraReps')} value={score.reps} onChange={(reps) => patch({ reps })} />
              )}
            </View>
          )}
          {scoreOk && (
            <Text className="mt-3 text-center text-2xl font-extrabold text-brand-teal" style={{ fontVariant: ['tabular-nums'] }}>
              {scoreText({ format: spec.format, timeSec, rounds: score.rounds, reps: score.reps, finished: score.finished }, t)}
            </Text>
          )}
        </View>
        <Text className="mt-1.5 text-xs leading-relaxed text-dark-400">{t(`wod.scoreHint.${spec.format}`)}</Text>

        {/* Logged after: when, and how long (a for-time's time is its length) */}
        {!ran && (
          <>
            <SectionTitle>{t('wod.when')}</SectionTitle>
            <View className="rounded-card border border-dark-600 bg-dark-800 px-4 py-1">
              <DayRow day={day} onChange={setDay} />
              {!(fortime && score.finished) && (
                <View className="border-t border-dark-600">
                  <ClockField label={t('wod.duration')} value={durationText} onChange={setDurationText} />
                </View>
              )}
            </View>
          </>
        )}

        <SectionTitle>{t('wod.howItWent')}</SectionTitle>
        <Segmented
          options={['rx', 'scaled'] as const}
          value={scaled ? 'scaled' : 'rx'}
          onChange={(v) => setScaled(v === 'scaled')}
          label={(v) => (v === 'rx' ? t('wod.rx') : t('wod.scaled'))}
        />
        <View className="mt-3">
          <FeelPicker value={feel} onChange={setFeel} />
        </View>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder={t('wod.notesPlaceholder')}
          placeholderTextColor={colors.neutral[400]}
          multiline
          maxLength={2000}
          className="mt-3 min-h-[72px] rounded-card border border-dark-600 bg-dark-800 px-4 py-3 text-[15px] text-dark-100"
          textAlignVertical="top"
        />

        {!draft.wodId && !draft.benchmark && (
          <View className="mt-4 flex-row items-center justify-between rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
            <View className="flex-1 pr-3">
              <Text className="text-[15px] text-dark-100">{t('wod.keep')}</Text>
              <Text className="text-xs text-dark-400">{t('wod.keepSub')}</Text>
            </View>
            <Switch value={keep} onValueChange={setKeep} />
          </View>
        )}
      </KeyboardAwareScrollView>

      <View className="border-t border-dark-600 bg-dark-900 px-5 pt-3" style={{ paddingBottom: insets.bottom + 10 }}>
        <Button label={t('wod.saveResult')} onPress={save} loading={saving} disabled={!canSave} />
      </View>
    </View>
  )
}

/** "4:05"-style time, typed; a bare number is minutes */
function ClockField({ label, value, onChange, big = false }: { label: string; value: string; onChange: (v: string) => void; big?: boolean }) {
  const colors = useThemeColors()
  const invalid = value.trim() !== '' && parseClock(value) == null
  return (
    <View className={`flex-row items-center justify-between ${big ? '' : 'py-2'}`}>
      <Text className="text-[15px] text-dark-100">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="m:ss"
        placeholderTextColor={colors.neutral[500]}
        keyboardType="numbers-and-punctuation"
        returnKeyType="done"
        maxLength={8}
        accessibilityLabel={label}
        className={`rounded-lg bg-dark-700 px-3 py-2 text-center font-extrabold ${invalid ? 'text-brand-red' : 'text-dark-100'} ${big ? 'w-[150px] text-[28px]' : 'w-[110px] text-[17px]'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      />
    </View>
  )
}

/** The day it was done; never the future */
function DayRow({ day, onChange }: { day: string; onChange: (day: string) => void }) {
  const { t, intl } = useT()
  const [picking, setPicking] = useState(false)
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const label = day === localDay(new Date()) ? t('wod.today') : date.toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <View className="py-2">
      <Pressable onPress={() => setPicking((p) => !p)} className="flex-row items-center justify-between active:opacity-70">
        <Text className="text-[15px] text-dark-100">{t('wod.day')}</Text>
        <Text className="text-[15px] font-semibold text-brand-teal">{label} ▾</Text>
      </Pressable>
      {picking && (
        <DateTimePicker
          value={date}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          maximumDate={new Date()}
          onChange={(event, picked) => {
            if (Platform.OS !== 'ios' || event.type !== 'set' || picked) setPicking(false)
            if (event.type === 'set' && picked) onChange(localDay(picked))
          }}
        />
      )}
    </View>
  )
}

/** Saved: the score, and whether it beat the last best */
function Saved({ logged }: { logged: LoggedWod }) {
  const { t, intl } = useT()
  const insets = useSafeAreaInsets()
  const { result, previousBest, isBest } = logged
  return (
    <View className="flex-1 items-center justify-center bg-dark-900 px-8" style={{ paddingBottom: insets.bottom + 16 }}>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      {isBest && (
        <View className="mb-4 flex-row items-center gap-2 rounded-full bg-brand-teal/15 px-4 py-2">
          <TrophyIcon className="h-4 w-4 text-brand-teal" />
          <Text className="text-sm font-bold text-brand-teal">{t('wod.newBest')}</Text>
        </View>
      )}
      <Text className="text-center text-lg font-bold text-dark-100">{result.name}</Text>
      <Text className="mt-2 text-[56px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{scoreText(result, t)}</Text>
      <Text className="text-sm text-dark-300">{result.scaled ? t('wod.scaled') : t('wod.rx')}</Text>
      {previousBest && (
        <Text className="mt-4 text-center text-sm text-dark-400">
          {t(isBest ? 'wod.beat' : 'wod.bestStill', {
            score: scoreText(previousBest, t),
            date: new Date(previousBest.dateTime).toLocaleDateString(intl, { day: 'numeric', month: 'short' }),
          })}
        </Text>
      )}
      {!previousBest && (result.wodId || result.benchmark) && (
        <Text className="mt-4 text-center text-sm text-dark-400">{t('wod.firstTime')}</Text>
      )}
      <Text className="mt-2 text-center text-xs leading-relaxed text-dark-400">{t('wod.inCalendar')}</Text>
      <View className="mt-8 w-full">
        <Button label={t('wod.done')} onPress={() => router.dismissTo('/workout/wod')} />
      </View>
    </View>
  )
}
