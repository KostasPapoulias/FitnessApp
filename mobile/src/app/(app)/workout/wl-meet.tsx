import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TrophyIcon } from '../../../components/icons'
import { Barbell } from '../../../components/lifting/Barbell'
import { BarOptions, LoadBarSheet } from '../../../components/lifting/LoadBarSheet'
import { isFemale } from '../../../components/muscle/MuscleMap'
import { StepButton } from '../../../components/workout/Stepper'
import { useNow } from '../../../hooks/useNow'
import { useT } from '../../../i18n'
import {
  Attempt, clockSeconds, meetAttempts, meetResult, minimumWeight, plannedThird, recordResult, Result,
} from '../../../lib/meet'
import { Loadout, platesFor } from '../../../lib/plates'
import { hapticCountdownTick, hapticRestComplete } from '../../../lib/restAlert'
import { fmtTime } from '../../../lib/workout'
import { workoutService } from '../../../services/workout.service'
import { useAuthStore } from '../../../store/useAuthStore'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { maxForBase, useWeightliftingStore } from '../../../store/useWeightliftingStore'

type Phase = 'setup' | 'attempt' | 'break' | 'done'
const BREAK_SECONDS = 10 * 60

/**
 * A mock meet: three snatch and three clean & jerk attempts on a real clock,
 * with the competition rules. Lifting under the clock and the declared
 * weights is the point: it's how meet nerves get familiar. Every attempt is
 * logged as a single, so PRs and history count it.
 *
 * A weight can also be set by loading the bar plate by plate (LoadBarSheet),
 * and the attempt and break screens draw the bar as it should be loaded.
 */
export default function MockMeet() {
  const { t } = useT()
  const insets = useSafeAreaInsets()
  const summary = useWeightliftingStore((s) => s.summary)
  const lifts = useWeightliftingStore((s) => s.lifts)
  const now = useNow(250)

  const [phase, setPhase] = useState<Phase>('setup')
  const [aim, setAim] = useState<'safe' | 'pr'>('safe')
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [index, setIndex] = useState(0)
  const [clockEnd, setClockEnd] = useState<number | null>(null)
  const [session, setSession] = useState<{ id: string; startedAt: number; we: Record<'snatch' | 'cj', string> } | null>(null)
  const [busy, setBusy] = useState(false)
  const [prs, setPrs] = useState<string[]>([])
  // The bar for the whole meet: women's 15 kg or men's 20 kg (from the profile), collars on
  const [loadout, setLoadout] = useState<Loadout>(() => ({
    bar: isFemale(useAuthStore.getState().user?.profile?.gender) ? 15 : 20,
    collars: true,
  }))
  // The load-bar sheet. The index is kept after closing, so the sheet keeps its content while it slides away
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetIndex, setSheetIndex] = useState(0)
  const openSheet = (i: number) => {
    setSheetIndex(i)
    setSheetOpen(true)
  }

  useFocusEffect(
    useCallback(() => {
      if (!useWeightliftingStore.getState().summary) void useWeightliftingStore.getState().load()
    }, []),
  )

  const snatchMax = maxForBase(summary, 'SNATCH')?.weight ?? null
  const cjMax = maxForBase(summary, 'CLEAN_AND_JERK')?.weight ?? null

  // The plan follows the aim; weights the athlete changes are kept on top of it
  const [edited, setEdited] = useState<Attempt[] | null>(null)
  const planned = snatchMax && cjMax ? meetAttempts(plannedThird(snatchMax, aim), plannedThird(cjMax, aim)) : []
  const setupAttempts = edited ?? planned

  // ── the clock ──
  const left = clockEnd ? Math.ceil((clockEnd - now) / 1000) : 0
  const warned = useRef<number | null>(null)
  useEffect(() => {
    if (!clockEnd) return
    // 30 s: declare the next weight. 10 s and 0: hurry
    for (const mark of [30, 10, 0]) {
      if (left <= mark && (warned.current ?? 999) > mark) {
        warned.current = mark
        void (mark === 0 ? hapticRestComplete() : hapticCountdownTick())
      }
    }
  }, [left, clockEnd])
  const startClock = (seconds: number) => {
    warned.current = null
    setClockEnd(Date.now() + seconds * 1000)
  }

  // The attempts on screen: the plan before the meet starts, the real ones after
  const list = phase === 'setup' ? setupAttempts : attempts

  const setWeight = (i: number, weight: number) => {
    const apply = (a: Attempt[]) => a.map((x, j) => (j === i ? { ...x, weight: Math.max(minimumWeight(a, i), weight) } : x))
    if (phase === 'setup') setEdited(apply(setupAttempts))
    else setAttempts(apply)
  }

  const start = async () => {
    const snatch = lifts.find((l) => l.name === 'Snatch')
    const cj = lifts.find((l) => l.name === 'Clean & Jerk')
    if (!snatch || !cj) return
    setBusy(true)
    try {
      const s = await workoutService.startSession()
      const [weS, weC] = await Promise.all([
        workoutService.addExercise(s.id, { exerciseId: snatch.id, orderIndex: 1 }),
        workoutService.addExercise(s.id, { exerciseId: cj.id, orderIndex: 2 }),
      ])
      setSession({ id: s.id, startedAt: Date.now(), we: { snatch: weS.id, cj: weC.id } })
      setAttempts(setupAttempts)
      setIndex(0)
      setPhase('attempt')
      startClock(clockSeconds(setupAttempts[0]))
    } catch {
      Alert.alert(t('common.offline'))
    } finally {
      setBusy(false)
    }
  }

  const result = async (r: Result) => {
    if (!session || busy) return
    const a = attempts[index]
    setBusy(true)
    try {
      // The snatch is logged as a classic snatch; the C&J has no options
      const { prs: found } = await workoutService.logSet(session.id, {
        workoutExerciseId: session.we[a.lift],
        setNumber: a.n,
        setType: 'STRENGTH',
        reps: 1,
        weight: a.weight,
        restSeconds: clockSeconds(a),
        lift: {
          madeReps: r === 'good' ? 1 : 0,
          start: a.lift === 'snatch' ? 'floor' : null,
          receive: a.lift === 'snatch' ? 'squat' : null,
        },
      })
      if (found.some((p) => p.reps === 1 && p.previous != null)) {
        setPrs((p) => [...p, `${t(a.lift === 'snatch' ? 'meet.snatch' : 'meet.cj')} ${a.weight} kg`])
      }
    } catch {
      // Logged or not, the meet goes on; the result stays on screen
    }
    const next = recordResult(attempts, index, r)
    setAttempts(next)
    setBusy(false)
    if (index === 2) {
      setPhase('break')
      startClock(BREAK_SECONDS)
      setIndex(3)
    } else if (index === 5) {
      finish()
    } else {
      setIndex(index + 1)
      startClock(clockSeconds(next[index + 1]))
    }
  }

  const endBreak = () => {
    setPhase('attempt')
    startClock(clockSeconds(attempts[3]))
  }

  const finish = async () => {
    setClockEnd(null)
    setPhase('done')
    if (!session) return
    try {
      await workoutService.finishSession(session.id, Math.round((Date.now() - session.startedAt) / 1000))
      void useFatigueStore.getState().fetchFatigue()
    } catch {
      // The attempts are logged; the session is swept or can be finished later
    }
  }

  const sheetLift = list[sheetIndex]?.lift ?? 'snatch'
  const sheet = (
    <LoadBarSheet
      visible={sheetOpen}
      weight={list[sheetIndex]?.weight ?? 0}
      minimum={minimumWeight(list, sheetIndex)}
      max={sheetLift === 'snatch' ? snatchMax : cjMax}
      liftLabel={t(sheetLift === 'snatch' ? 'meet.snatch' : 'meet.cj')}
      loadout={loadout}
      onLoadout={setLoadout}
      onUse={(kg) => {
        setWeight(sheetIndex, kg)
        setSheetOpen(false)
      }}
      onClose={() => setSheetOpen(false)}
    />
  )

  // ── setup ──
  if (phase === 'setup') {
    return (
      <ScrollView className="flex-1 bg-dark-900" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-5 pb-10 pt-2">
        <Text className="mb-4 text-xs leading-relaxed text-dark-400">{t('meet.intro')}</Text>
        {!snatchMax || !cjMax ? (
          <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
            <Text className="text-sm text-dark-300">{t('meet.needMaxes')}</Text>
          </View>
        ) : (
          <>
            <View className="mb-5 flex-row gap-2">
              {(['safe', 'pr'] as const).map((a) => (
                <Pressable
                  key={a}
                  onPress={() => {
                    setAim(a)
                    setEdited(null)
                  }}
                  className={`flex-1 rounded-btn border px-3 py-3 ${aim === a ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-800'}`}
                >
                  <Text className={`text-sm font-bold ${aim === a ? 'text-brand-teal' : 'text-dark-100'}`}>{t(a === 'safe' ? 'meet.aimSafe' : 'meet.aimPr')}</Text>
                  <Text className="mt-0.5 text-[11px] text-dark-400">{t(a === 'safe' ? 'meet.aimSafeSub' : 'meet.aimPrSub')}</Text>
                </Pressable>
              ))}
            </View>
            <View className="mb-4 rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
              <Text className="mb-2 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('meet.barTitle')}</Text>
              <BarOptions loadout={loadout} onChange={setLoadout} />
              <Text className="mt-2 text-[11px] leading-relaxed text-dark-400">{t('meet.tapToLoad')}</Text>
            </View>
            {(['snatch', 'cj'] as const).map((lift) => (
              <View key={lift} className="mb-4 rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
                <Text className="mb-2 text-[11px] font-bold tracking-[1.4px] text-dark-300">
                  {t(lift === 'snatch' ? 'meet.snatchUpper' : 'meet.cjUpper')} · {t('wl.max', { kg: lift === 'snatch' ? snatchMax : cjMax })}
                </Text>
                {setupAttempts.map((a, i) =>
                  a.lift !== lift ? null : (
                    <View key={i} className="flex-row items-center justify-between py-1.5">
                      <Text className="text-sm text-dark-200">{t('meet.attemptN', { n: a.n })}</Text>
                      <View className="flex-row items-center gap-2">
                        <StepButton label="−" onPress={() => setWeight(i, a.weight - 1)} />
                        <Pressable
                          onPress={() => openSheet(i)}
                          accessibilityRole="button"
                          accessibilityHint={t('meet.loadHint')}
                          className="w-[76px] items-center rounded-lg border border-dark-500 py-1 active:opacity-60"
                        >
                          <Text className="text-base font-extrabold text-dark-100">{a.weight} kg</Text>
                        </Pressable>
                        <StepButton label="+" onPress={() => setWeight(i, a.weight + 1)} />
                      </View>
                    </View>
                  ),
                )}
              </View>
            ))}
            <Text className="mb-4 text-[11px] leading-relaxed text-dark-400">{t('meet.rules')}</Text>
            <Pressable onPress={start} disabled={busy} className={`items-center rounded-btn bg-brand-teal py-4 active:opacity-80 ${busy ? 'opacity-50' : ''}`}>
              <Text className="text-[16px] font-extrabold text-black">{t('meet.start')}</Text>
            </Pressable>
          </>
        )}
        {sheet}
      </ScrollView>
    )
  }

  // ── results ──
  if (phase === 'done') {
    const r = meetResult(attempts)
    return (
      <ScrollView className="flex-1 bg-dark-900" contentContainerClassName="px-5" contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: 40 }}>
        <View className="items-center">
          <TrophyIcon className="h-12 w-12 text-brand-teal" />
          <Text className="mt-2 text-[26px] font-extrabold text-dark-100">
            {r.total != null ? t('meet.total', { kg: r.total }) : t('meet.bombOut')}
          </Text>
          <Text className="mt-1 text-sm text-dark-300">{t('meet.madeOf', { made: r.made })}</Text>
        </View>
        <View className="mt-5 flex-row gap-2.5">
          {([['meet.snatch', r.snatch], ['meet.cj', r.cj]] as const).map(([label, kg]) => (
            <View key={label} className="flex-1 items-center rounded-card border border-dark-600 bg-dark-800 py-4">
              <Text className="text-xl font-extrabold text-dark-100">{kg != null ? `${kg} kg` : '—'}</Text>
              <Text className="mt-1 text-[11px] text-dark-300">{t(label)}</Text>
            </View>
          ))}
        </View>
        {prs.length > 0 && (
          <View className="mt-4 rounded-card border border-brand-yellow/40 bg-brand-yellow/10 px-4 py-3">
            <Text className="text-[11px] font-bold tracking-wider text-brand-yellow">{t('wl.newRecords')}</Text>
            {prs.map((p) => <Text key={p} className="mt-1 text-sm font-semibold text-dark-100">{p}</Text>)}
          </View>
        )}
        <View className="mt-4 gap-1.5">
          {attempts.map((a, i) => (
            <View key={i} className="flex-row justify-between rounded-btn bg-dark-800 px-4 py-2.5">
              <Text className="text-sm text-dark-200">{t(a.lift === 'snatch' ? 'meet.snatch' : 'meet.cj')} {a.n}</Text>
              <Text className={`text-sm font-bold ${a.result === 'good' ? 'text-brand-green' : 'text-brand-red'}`}>
                {a.weight} kg {a.result === 'good' ? '✓' : '✗'}
              </Text>
            </View>
          ))}
        </View>
        <Pressable onPress={() => router.back()} className="mt-6 items-center rounded-btn bg-brand-teal py-4 active:opacity-80">
          <Text className="text-[16px] font-extrabold text-black">{t('common.done')}</Text>
        </Pressable>
      </ScrollView>
    )
  }

  // ── break between the lifts ──
  if (phase === 'break') {
    return (
      <View className="flex-1 items-center justify-center bg-dark-900 px-8">
        <Text className="text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('meet.break')}</Text>
        <Text className="mt-2 text-[56px] font-extrabold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{fmtTime(Math.max(0, left))}</Text>
        <Text className="mt-2 text-center text-sm text-dark-300">{t('meet.breakHint', { kg: attempts[3].weight })}</Text>
        <View className="mt-6 w-full">
          <Barbell side={platesFor(attempts[3].weight, loadout)} collars={loadout.collars} height={110} />
        </View>
        <Pressable onPress={endBreak} className="mt-8 w-full items-center rounded-btn bg-brand-teal py-4 active:opacity-80">
          <Text className="text-[16px] font-extrabold text-black">{t('meet.toCj')}</Text>
        </Pressable>
      </View>
    )
  }

  // ── an attempt, on the clock ──
  const a = attempts[index]
  const following = a.n > 1
  return (
    <View className="flex-1 bg-dark-900 px-5" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
      <Text className="text-center text-[11px] font-bold tracking-[1.4px] text-dark-300">
        {t(a.lift === 'snatch' ? 'meet.snatchUpper' : 'meet.cjUpper')} · {t('meet.attemptN', { n: a.n })}
      </Text>
      <Text className="mt-2 text-center text-[64px] font-extrabold text-dark-100">{a.weight} kg</Text>
      <View className="mt-2 flex-row items-center justify-center gap-3">
        <StepButton label="−" onPress={() => setWeight(index, a.weight - 1)} disabled={a.weight <= minimumWeight(attempts, index)} />
        <Text className="text-xs text-dark-400">{t('meet.change')}</Text>
        <StepButton label="+" onPress={() => setWeight(index, a.weight + 1)} />
      </View>

      {/* What the loaders put on; tap it to set the weight plate by plate */}
      <Pressable
        onPress={() => openSheet(index)}
        accessibilityRole="button"
        accessibilityLabel={t('meet.loadHint')}
        className="mt-4 rounded-card bg-dark-800 pb-2 pt-1 active:opacity-80"
      >
        <Barbell side={platesFor(a.weight, loadout)} collars={loadout.collars} height={112} />
        <Text className="text-center text-[11px] text-dark-400">{t('meet.loadHint')}</Text>
      </Pressable>

      <View className="mt-5 items-center">
        <Text className="text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('meet.clock')}</Text>
        <Text
          className={`text-[72px] font-extrabold ${left <= 0 ? 'text-brand-red' : left <= 30 ? 'text-brand-orange' : 'text-dark-100'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {left <= 0 ? t('meet.time') : fmtTime(left)}
        </Text>
        <Text className="mt-1 text-center text-xs text-dark-400">
          {left <= 0 ? t('meet.timeHint') : left <= 30 ? t('meet.hurry') : t(following ? 'meet.followingSelf' : 'meet.called')}
        </Text>
      </View>

      <View className="mt-auto flex-row gap-3">
        <Pressable onPress={() => result('noLift')} disabled={busy} className="flex-1 items-center rounded-btn border border-brand-red/50 bg-brand-red/15 py-5 active:opacity-70">
          <Text className="text-[16px] font-extrabold text-brand-red">{t('meet.noLift')}</Text>
        </Pressable>
        <Pressable onPress={() => result('good')} disabled={busy} className="flex-1 items-center rounded-btn bg-brand-green py-5 active:opacity-80">
          <Text className="text-[16px] font-extrabold text-black">{t('meet.goodLift')}</Text>
        </Pressable>
      </View>
      {sheet}
    </View>
  )
}
