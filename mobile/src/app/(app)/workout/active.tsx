import { router } from 'expo-router'
import { ReactNode, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'
import { KeyboardAwareScrollView, KeyboardToolbar } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AlertTriangleIcon, WifiOffIcon } from '../../../components/icons'
import { useTabBarClearance } from '../../../components/workout/ContinueTray'
import { NumberInput } from '../../../components/workout/NumberInput'
import { LiftSetCard, PrBanner } from '../../../components/workout/LiftSetCard'
import { RestTimer } from '../../../components/workout/RestTimer'
import { StepButton } from '../../../components/workout/Stepper'
import { useNow } from '../../../hooks/useNow'
import { MessageKey, useT } from '../../../i18n'
import { hapticRestComplete, hapticSetLogged, prepareRestAlerts } from '../../../lib/restAlert'
import { liftName, percentOf, restForPercent } from '../../../lib/weightlifting'
import {
  BOUNDS, clamp, firstLiveFrom, fmtTime, isFinalSet, isSetDone, nextLoad, nextPosition, rpeColor, rpeTint,
} from '../../../lib/workout'
import { useSessionPrefsStore } from '../../../store/useSessionPrefsStore'
import { LogError, useWorkoutStore } from '../../../store/useWorkoutStore'
import { useThemeColors } from '../../../theme/useThemeColors'

const LOG_ERRORS: Record<LogError, MessageKey> = {
  notStarted: 'live.errNotStarted',
  notAttached: 'live.errNotAttached',
  rejected: 'live.errRejected',
  unsaved: 'live.errUnsaved',
}

/**
 * The live workout (strength). One set at a time: adjust the numbers, tap
 * "Set done", rest, repeat. The last set goes to the Finish screen.
 *
 * Flow on "Set done":
 *   completeSet()  POST the set (or queue it offline)    → store.completedSets
 *   startRest(s)   save the deadline, schedule a notification → this screen shows <RestTimer>
 *   rest ends      haptic, advance() to the next set     → back to the set card
 *
 * Everything lives in useWorkoutStore (persisted), so this screen can be
 * closed and reopened at any point and picks up exactly where it was.
 */
export default function ActiveWorkout() {
  const { t, tn } = useT()
  const insets = useSafeAreaInsets()
  const haptic = useSessionPrefsStore((s) => s.haptic)
  const { teal } = useThemeColors()

  const selected = useWorkoutStore((s) => s.selectedExercises)
  const sessionId = useWorkoutStore((s) => s.sessionId)
  const startedAt = useWorkoutStore((s) => s.sessionStartedAt)
  const exIdx = useWorkoutStore((s) => s.currentExerciseIndex)
  const setIdx = useWorkoutStore((s) => s.currentSetIndex)
  const completed = useWorkoutStore((s) => s.completedSets)
  const resting = useWorkoutStore((s) => s.rest != null)
  const startError = useWorkoutStore((s) => s.startError)
  const store = useWorkoutStore.getState()

  const [logging, setLogging] = useState(false)
  // The real double-tap guard: state updates a render late, a ref at once
  const logInFlight = useRef(false)
  const leaving = useRef(false)

  const now = useNow(1000)
  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0

  const begin = () => {
    const s = useWorkoutStore.getState()
    if (s.sessionId || s.selectedExercises.length === 0) return
    // While it runs, sessionId is null and the screen shows "Starting…"
    s.startSession().catch(() => {}) // shown through startError
  }

  useEffect(() => {
    begin()
    // The permission prompt comes now, when "rest notifications" makes sense
    void prepareRestAlerts()
    // Once, on arrival. `begin` reads fresh store state, so it needs no deps
  }, [])

  const goFinish = () => {
    if (leaving.current) return
    leaving.current = true
    // replace: Back must never return to a workout that's over
    router.replace('/workout/finish')
  }

  const endWorkout = () => {
    const nothingLogged = useWorkoutStore.getState().completedSets.length === 0
    Alert.alert(t('live.endTitle'), t(nothingLogged ? 'live.endEmptyBody' : 'live.endBody'), [
      { text: t('live.keepGoing'), style: 'cancel' },
      {
        text: t(nothingLogged ? 'start.discard' : 'live.endConfirm'),
        style: 'destructive',
        onPress: async () => {
          if (!nothingLogged) return goFinish()
          // An empty session isn't worth keeping in history
          const id = useWorkoutStore.getState().sessionId
          try {
            if (id) await useWorkoutStore.getState().discardSession(id)
          } catch {
            // Offline: drop it here; the server sweeps abandoned sessions itself
            useWorkoutStore.getState().reset()
          }
          router.dismissAll()
        },
      },
    ])
  }

  const setDone = async () => {
    if (logInFlight.current) return
    logInFlight.current = true
    setLogging(true)
    try {
      // Decide before awaiting: the position can move meanwhile
      const s = useWorkoutStore.getState()
      const final = isFinalSet(s.selectedExercises, s.currentExerciseIndex, s.currentSetIndex)
      const se = s.selectedExercises[s.currentExerciseIndex]
      const done = se?.sets[s.currentSetIndex]
      // Lifts rest by intensity (heavier = longer) unless the rest was set by hand
      const restSeconds = se?.lift && !se.restManual && done
        ? restForPercent(percentOf(done.weight, se.lift.max?.weight))
        : done?.restSeconds ?? 90
      if (!(await s.completeSet())) return
      // A PR gets the bigger buzz
      const pr = useWorkoutStore.getState().lastPrs.length > 0
      if (haptic) void (pr ? hapticRestComplete() : hapticSetLogged())
      if (final) goFinish()
      else if (restSeconds > 0) s.startRest(restSeconds)
      else s.advance()
    } finally {
      logInFlight.current = false
      setLogging(false)
    }
  }

  const current = selected[exIdx]
  const plan = current?.sets[setIdx]

  // ── rest ──
  if (resting && current && plan) {
    return (
      <View className="flex-1">
        <RestTimer
          loggedLine={
            current.lift
              ? t('wl.setLogged', { n: setIdx + 1, kg: plan.weight, reps: plan.reps, made: plan.made ?? plan.reps })
              : t('rest.setLogged', { n: setIdx + 1, reps: plan.reps, kg: plan.weight, rpe: plan.rpe })
          }
          workoutTime={fmtTime(elapsed)}
          // Lifts rest as a guide (count up, you decide); strength counts down
          mode={current.lift ? 'guide' : 'countdown'}
          onDone={() => {
            if (haptic) void hapticRestComplete()
            if (!useWorkoutStore.getState().advance()) goFinish()
          }}
          onSkip={() => {
            if (!useWorkoutStore.getState().advance()) goFinish()
          }}
        />
        <PrBanner />
      </View>
    )
  }

  // ── couldn't start ──
  if (startError) {
    return (
      <Centered>
        <AlertTriangleIcon className="mb-4 h-9 w-9 text-brand-yellow" />
        <Text className="mb-2 font-semibold text-dark-100">{t('live.startFailed')}</Text>
        <Text className="mb-6 text-center text-[13px] text-dark-300">{t('live.startFailedBody')}</Text>
        <Pressable
          onPress={() => {
            store.clearErrors()
            begin()
          }}
          className="w-full items-center rounded-btn bg-brand-teal py-3.5 active:opacity-80"
        >
          <Text className="font-bold text-black">{t('common.tryAgain')}</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} className="mt-4">
          <Text className="text-sm text-dark-400">{t('live.backToPlan')}</Text>
        </Pressable>
      </Centered>
    )
  }

  // ── starting ──
  if (!sessionId && selected.length > 0) {
    return (
      <Centered>
        <ActivityIndicator size="large" color={teal} />
        <Text className="mt-4 font-semibold text-dark-100">{t('live.starting')}</Text>
        <Text className="mt-1 text-xs text-dark-300">{tn('live.exerciseCount', selected.length)}</Text>
      </Centered>
    )
  }

  // ── nothing to do ──
  if (!current || !plan) {
    return (
      <Centered>
        <Text className="mb-4 text-lg text-dark-100">{t('live.noExercises')}</Text>
        <Pressable onPress={() => router.dismissAll()} className="rounded-btn bg-brand-teal px-6 py-3 active:opacity-80">
          <Text className="font-bold text-black">{t('live.browseExercises')}</Text>
        </Pressable>
      </Centered>
    )
  }

  const ex = current.exercise
  const liveCount = selected.filter((se) => !se.skipped).length
  const liveNumber = selected.slice(0, exIdx + 1).filter((se) => !se.skipped).length

  /** Jump to another exercise, landing on its first set not yet logged */
  const goToExercise = (dir: 1 | -1) => {
    let i = exIdx + dir
    while (i >= 0 && i < selected.length && selected[i].skipped) i += dir
    if (i < 0 || i >= selected.length) return
    const firstOpen = selected[i].sets.findIndex((_, j) => !isSetDone(completed, selected[i].exercise.id, j))
    store.setCurrent(i, Math.max(0, firstOpen))
  }
  const hasPrev = exIdx > 0 && selected.slice(0, exIdx).some((se) => !se.skipped)
  const hasNext = firstLiveFrom(selected, exIdx + 1) >= 0

  // What comes after this set
  const next = nextPosition(selected, exIdx, setIdx)
  const upNext = !next
    ? { title: t('live.lastSetTitle'), detail: t('live.lastSetDetail') }
    : next.exIdx === exIdx
      ? (() => {
          const n = current.sets[next.setIdx]
          return {
            title: t('live.nextSetTitle', { n: next.setIdx + 1 }),
            detail: current.lift
              ? t('wl.nextSetDetail', { kg: n.weight, reps: n.reps })
              : t('live.nextSetDetail', { kg: n.weight, reps: n.reps, rpe: n.rpe }),
          }
        })()
      : {
          title: liftName(selected[next.exIdx].exercise),
          detail: t('live.nextExerciseDetail', { sets: selected[next.exIdx].sets.length }),
        }

  return (
    <View className="flex-1 bg-dark-900">
      <KeyboardAwareScrollView
        bottomOffset={60}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-5"
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120 }}
      >
        {/* Top bar: clock, and which exercise of how many */}
        <View className="flex-row items-start justify-between border-b border-dark-600 pb-3.5">
          <View>
            <View className="flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full bg-brand-red" />
              <Text className="text-xs font-bold tracking-wide text-brand-red">{t('live.badge')}</Text>
            </View>
            <Text className="mt-2 text-xs text-dark-300">{t('live.workoutTime')}</Text>
            <Text className="mt-0.5 text-[30px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
              {fmtTime(elapsed)}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-xs text-dark-300">{t('live.exercise')}</Text>
            <View className="mt-1 flex-row items-center gap-2">
              <StepButton label="‹" onPress={() => goToExercise(-1)} disabled={!hasPrev} accessibilityLabel={t('live.prevExercise')} />
              <Text className="text-[26px] font-extrabold text-dark-100">
                {liveNumber}
                <Text className="text-base text-dark-500">/{liveCount}</Text>
              </Text>
              <StepButton label="›" onPress={() => goToExercise(1)} disabled={!hasNext} accessibilityLabel={t('live.nextExercise')} />
            </View>
          </View>
        </View>

        <Text numberOfLines={2} className="mt-4 text-[22px] font-extrabold text-dark-100">{liftName(ex)}</Text>
        <Text numberOfLines={1} className="mt-0.5 text-[12.5px] text-dark-300">
          {ex.muscles.map((m) => m.name).join(' · ')}
        </Text>

        {/* One segment per set: done, current, to do. Tap to jump to a set */}
        <View className="mt-4 flex-row gap-2">
          {current.sets.map((_, i) => {
            const done = isSetDone(completed, ex.id, i)
            const active = i === setIdx
            return (
              <Pressable key={i} onPress={() => store.setCurrent(exIdx, i)} hitSlop={6} className="flex-1">
                <View className={`h-1 rounded-full ${done || active ? 'bg-brand-teal' : 'bg-dark-600'}`} />
                <Text
                  className={`mt-1.5 text-xs ${active ? 'font-bold text-brand-teal' : done ? 'text-dark-200' : 'text-dark-400'}`}
                >
                  {t('live.setLabel', { n: i + 1 })} {done ? '✓' : active ? '←' : ''}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {/* key: a new set gets a fresh card, so its quick chips re-anchor */}
        {current.lift ? (
          <LiftSetCard exIdx={exIdx} setIdx={setIdx} />
        ) : (
          <SetCard key={`${exIdx}:${setIdx}`} exIdx={exIdx} setIdx={setIdx} />
        )}

        <Pressable
          onPress={setDone}
          disabled={logging}
          className={`mt-3 items-center rounded-btn bg-brand-teal py-[17px] active:opacity-80 ${logging ? 'opacity-60' : ''}`}
        >
          <Text className="text-[17px] font-extrabold text-black">{logging ? t('live.logging') : t('live.setDone')}</Text>
        </Pressable>

        <View className="mt-4 rounded-card border border-dark-600 bg-dark-800 px-4 py-3.5">
          <Text className="mb-1 text-[10px] tracking-widest text-dark-400">{t('live.upNext')}</Text>
          <Text className="text-[15px] font-bold text-dark-100">{upNext.title}</Text>
          <Text className="mt-0.5 text-[12.5px] text-dark-300">{upNext.detail}</Text>
        </View>

        <Pressable
          onPress={endWorkout}
          className="mt-3.5 items-center rounded-btn border border-brand-red/40 bg-brand-red/10 py-3.5 active:opacity-70"
        >
          <Text className="text-sm font-bold text-brand-red">{t('live.end')}</Text>
        </Pressable>
      </KeyboardAwareScrollView>

      <StatusToast />
      <PrBanner />
      <KeyboardToolbar doneText={t('common.done')} showArrows={false} />
    </View>
  )
}

/**
 * The current set: weight and reps (stepper, typed value, quick chips), then
 * RPE. Edits go to the plan in the store, so "Set done" logs what's shown.
 */
/** Quick-chip values around a base: one step down, the value, two steps up */
const chipsFor = (base: { weight: number; reps: number }) => ({
  weight: [...new Set([Math.max(0, nextLoad(base.weight, -1)), base.weight, nextLoad(base.weight, 1), nextLoad(nextLoad(base.weight, 1), 1)])],
  reps: [...new Set([Math.max(1, base.reps - 2), base.reps, base.reps + 2, base.reps + 4])],
})

function SetCard({ exIdx, setIdx }: { exIdx: number; setIdx: number }) {
  const { t } = useT()
  const set = useWorkoutStore((s) => s.selectedExercises[exIdx]?.sets[setIdx])
  const updateSet = useWorkoutStore((s) => s.updateSet)

  // Quick chips: one step down, the value, two up. They're anchored to the
  // value the set started with (the card remounts per set, see its key) and
  // re-centre only when the value leaves them, so tapping a chip doesn't make
  // the row jump. Updating state during render is React's documented way to
  // adjust state to new props; it re-renders before anything is drawn.
  const [anchor, setAnchor] = useState(() => ({ weight: set?.weight ?? 0, reps: set?.reps ?? 0 }))
  if (!set) return null
  const update = (patch: Parameters<typeof updateSet>[2]) => updateSet(exIdx, setIdx, patch)

  const held = chipsFor(anchor)
  const base = {
    weight: held.weight.includes(set.weight) ? anchor.weight : set.weight,
    reps: held.reps.includes(set.reps) ? anchor.reps : set.reps,
  }
  if (base.weight !== anchor.weight || base.reps !== anchor.reps) setAnchor(base)
  const chips = chipsFor(base)

  return (
    <View className="mt-4 overflow-hidden rounded-card border border-brand-teal/30 bg-brand-teal/5">
      <View className="flex-row items-center gap-3 bg-brand-teal/10 px-4 py-3.5">
        <View className="h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-brand-teal">
          <Text className="text-base font-extrabold text-black">{setIdx + 1}</Text>
        </View>
        <Text className="text-base font-bold text-dark-100">{t('live.currentSet')}</Text>
      </View>

      <View className="flex-row gap-2.5 p-3.5">
        <ValueBox
          label={t('live.weightKg')}
          value={set.weight}
          kind="weight"
          chips={chips.weight}
          onMinus={() => update({ weight: Math.max(0, nextLoad(set.weight, -1)) })}
          onPlus={() => update({ weight: nextLoad(set.weight, 1) })}
          onChange={(weight) => update({ weight })}
        />
        <ValueBox
          label={t('live.reps')}
          value={set.reps}
          kind="reps"
          chips={chips.reps}
          onMinus={() => update({ reps: clamp(set.reps - 1, BOUNDS.reps.min, BOUNDS.reps.max) })}
          onPlus={() => update({ reps: clamp(set.reps + 1, BOUNDS.reps.min, BOUNDS.reps.max) })}
          onChange={(reps) => update({ reps })}
        />
      </View>

      <View className="px-4 pb-4">
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-[11px] tracking-wide text-dark-300">RPE</Text>
          <Text className="text-[13px] font-bold" style={{ color: rpeColor(set.rpe) }}>
            RPE {set.rpe}
          </Text>
        </View>
        <View className="flex-row gap-[5px]">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
            const on = n === set.rpe
            return (
              <Pressable
                key={n}
                onPress={() => update({ rpe: n })}
                accessibilityLabel={`RPE ${n}`}
                accessibilityState={{ selected: on }}
                className="flex-1 items-center rounded-[9px] border py-2.5 active:opacity-70"
                style={{
                  borderColor: on ? rpeColor(n) : 'transparent',
                  backgroundColor: on ? rpeColor(n) : rpeTint(n),
                }}
              >
                <Text className="text-sm font-extrabold" style={{ color: on ? '#000' : rpeColor(n) }}>
                  {n}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    </View>
  )
}

function ValueBox({
  label, value, kind, chips, onMinus, onPlus, onChange,
}: {
  label: string
  value: number
  kind: 'weight' | 'reps'
  chips: number[]
  onMinus: () => void
  onPlus: () => void
  onChange: (v: number) => void
}) {
  const { intl } = useT()
  return (
    <View className="min-w-0 flex-1 rounded-btn border border-dark-600 bg-dark-800 px-2 py-3.5">
      <Text className="mb-2.5 text-center text-[10px] tracking-widest text-dark-300">{label}</Text>
      <View className="flex-row items-center gap-1.5">
        <StepButton size="lg" label="−" onPress={onMinus} />
        <NumberInput kind={kind} value={value} onChange={onChange} accessibilityLabel={label} className="flex-1 text-[24px]" />
        <StepButton size="lg" label="+" onPress={onPlus} />
      </View>
      <View className="mt-3 flex-row gap-1">
        {chips.map((c) => {
          const on = c === value
          return (
            <Pressable
              key={c}
              onPress={() => onChange(c)}
              className={`flex-1 items-center rounded-badge border py-1.5 ${on ? 'border-brand-teal bg-brand-teal' : 'border-dark-600 bg-dark-700'}`}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className={`text-[11px] font-bold ${on ? 'text-black' : 'text-dark-200'}`}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {c.toLocaleString(intl, { maximumFractionDigits: 2 })}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/**
 * Bottom toast. Red: a set was NOT saved, act now. Amber: sets are waiting on
 * the phone for a connection and will send themselves.
 */
function StatusToast() {
  const { t, tn } = useT()
  const logError = useWorkoutStore((s) => s.logError)
  const queued = useWorkoutStore((s) => s.queuedSetCount)
  const clearErrors = useWorkoutStore((s) => s.clearErrors)
  const bottom = useTabBarClearance()
  if (!logError && queued === 0) return null

  return (
    <View
      className={`absolute left-4 right-4 flex-row items-start gap-3 rounded-card border px-4 py-3.5 ${
        logError ? 'border-brand-red/50 bg-dark-800' : 'border-brand-orange/40 bg-dark-800'
      }`}
      style={{ bottom, boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}
    >
      {logError ? (
        <AlertTriangleIcon className="h-4 w-4 text-brand-red" />
      ) : (
        <WifiOffIcon className="h-4 w-4 text-brand-orange" />
      )}
      <Text className="flex-1 text-[13px] leading-snug text-dark-100">
        {logError ? t(LOG_ERRORS[logError]) : `${tn('live.queued', queued)} ${t('live.queuedUpload')}`}
      </Text>
      {logError && (
        <Pressable onPress={clearErrors} hitSlop={10}>
          <Text className="text-lg leading-none text-dark-300">×</Text>
        </Pressable>
      )}
    </View>
  )
}

function Centered({ children }: { children: ReactNode }) {
  return <View className="flex-1 items-center justify-center bg-dark-900 px-8">{children}</View>
}
