import { useKeepAwake } from 'expo-keep-awake'
import { router } from 'expo-router'
import { useEffect, useRef } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FormatTag, movementLine, specLine } from '../../../components/wod/bits'
import { useNow } from '../../../hooks/useNow'
import { useT } from '../../../i18n'
import { hapticCountdownTick, hapticRestComplete, hapticSetLogged } from '../../../lib/restAlert'
import { clockAt, clockText, plannedSeconds, totalRounds } from '../../../lib/wod'
import { useWodStore } from '../../../store/useWodStore'

/**
 * The WOD clock, live. A 10 s countdown, then the format's clock:
 *
 *   AMRAP      counts down the cap; tap each round as it's done
 *   For time   counts up (to the cap, if any); tap each round, the last one stops it
 *   EMOM       counts down each interval: which one, and (alternating) which movement
 *   Intervals  WORK / REST, counting down each
 *   Death By   counts down each interval; the reps are the interval's number
 *
 * Nothing is counted tick by tick: the store keeps when GO was and when
 * each round was tapped, and clockAt() works the clock out from the time
 * now. So a locked phone, the app in the background, or even the app being
 * killed and opened again, all come back to the right time. The screen is
 * kept awake (expo-keep-awake) while this screen is open.
 *
 * When it ends (the cap, the last interval, the last round, or End), it goes
 * on to wod-result with the score worked out.
 */
export default function WodLive() {
  useKeepAwake()
  const { t } = useT()
  const insets = useSafeAreaInsets()
  const draft = useWodStore((s) => s.draft)
  const live = useWodStore((s) => s.live)
  const now = useNow(200)

  const spec = draft?.spec
  const counting = !!live && now < live.startAt
  const clock = spec && live ? clockAt(spec, live.startAt, live.endedAt ?? now) : null
  const taps = live?.roundTaps.length ?? 0
  const rounds = spec ? totalRounds(spec) : 1

  // The clock is up (cap, last interval): end at the exact moment it ran out
  const over = !counting && !!clock?.over
  useEffect(() => {
    if (!over || !spec || !live || live.endedAt) return
    const planned = plannedSeconds(spec)
    useWodStore.getState().end(planned != null ? live.startAt + planned * 1000 : Date.now())
  }, [over, spec, live])

  // Ended: on to the score. replace, so Back from there goes to the builder, not a dead clock
  const ended = !!live?.endedAt
  useEffect(() => {
    if (ended) router.replace('/workout/wod-result')
  }, [ended])

  // Haptics: a tick in the last 3 s of the countdown and of each interval; a buzz at GO and at each new interval
  const secondsLeft = counting && live ? Math.ceil((live.startAt - now) / 1000) : clock?.toNext != null ? Math.ceil(clock.toNext) : null
  const beat = counting ? -1 : (clock?.interval ?? 0) * 2 + (clock?.working === false ? 1 : 0)
  const lastBeat = useRef<number | null>(null)
  useEffect(() => {
    if (lastBeat.current != null && beat !== lastBeat.current) void hapticRestComplete()
    lastBeat.current = beat
  }, [beat])
  useEffect(() => {
    if (secondsLeft != null && secondsLeft >= 1 && secondsLeft <= 3) void hapticCountdownTick()
  }, [secondsLeft])

  if (!spec || !live || !clock) return null
  const store = useWodStore.getState()

  const tapRound = () => {
    void hapticSetLogged()
    store.tapRound()
    // For time: the last round stops the clock
    if (spec.format === 'fortime' && taps + 1 >= rounds) store.end()
  }

  const stop = () => {
    if (counting) {
      store.cancelRun()
      router.back()
      return
    }
    Alert.alert(t('wod.endTitle'), t('wod.endBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('wod.discard'),
        style: 'destructive',
        onPress: () => {
          store.cancelRun()
          router.back()
        },
      },
      { text: t('wod.endAndScore'), onPress: () => store.end() },
    ])
  }

  // What the line under the clock says
  const interval = (clock.interval ?? 0) + 1
  const sub = (() => {
    switch (spec.format) {
      case 'amrap':
        return t('wod.live.left')
      case 'fortime':
        return spec.capSec ? t('wod.live.capAt', { cap: clockText(spec.capSec) }) : t('wod.live.forTime')
      case 'emom':
        return t('wod.live.interval', { n: interval, of: clock.intervals ?? 0 })
      case 'intervals':
        return `${clock.working ? t('wod.live.work') : t('wod.live.rest')} · ${t('wod.live.interval', { n: interval, of: clock.intervals ?? 0 })}`
      case 'deathby':
        return t('wod.live.deathby', { n: interval })
    }
  })()

  // Which movements are on now, and for how many reps
  const round = spec.format === 'fortime' ? Math.min(taps, rounds - 1) : 0
  const current = spec.format === 'emom' && spec.alternate ? (clock.interval ?? 0) % spec.movements.length : null
  const resting = spec.format === 'intervals' && clock.working === false
  // For time in one round: Finish is the only button
  const tappable = spec.format === 'amrap' || (spec.format === 'fortime' && rounds > 1)

  return (
    <View className={`flex-1 ${resting ? 'bg-dark-800' : 'bg-dark-900'}`} style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }}>
      <View className="flex-row items-center justify-between px-5">
        <Pressable onPress={stop} hitSlop={10} accessibilityRole="button">
          <Text className="text-[17px] font-semibold text-brand-red">{counting ? t('common.cancel') : t('wod.end')}</Text>
        </Pressable>
        <FormatTag format={spec.format} />
      </View>
      <Text className="mt-3 px-5 text-center text-lg font-bold text-dark-100" numberOfLines={1}>{draft.name || specLine(spec, t)}</Text>
      <Text className="px-5 text-center text-xs text-dark-400">{specLine(spec, t)}</Text>

      {/* The clock */}
      <View className="items-center py-6">
        {counting ? (
          <>
            <Text className="text-sm font-bold uppercase tracking-[2px] text-dark-300">{t('wod.live.getReady')}</Text>
            <Text className="text-[120px] font-extrabold text-brand-teal" style={{ fontVariant: ['tabular-nums'] }}>{secondsLeft}</Text>
          </>
        ) : (
          <>
            <Text
              className={`text-[88px] font-extrabold ${resting ? 'text-dark-300' : clock.working ? 'text-brand-teal' : 'text-dark-100'}`}
              style={{ fontVariant: ['tabular-nums'] }}
              accessibilityRole="timer"
            >
              {clockText(spec.format === 'fortime' ? Math.floor(clock.display) : Math.ceil(clock.display))}
            </Text>
            <Text className={`text-sm font-bold uppercase tracking-[1.5px] ${resting ? 'text-brand-yellow' : 'text-dark-300'}`}>{sub}</Text>
            {(spec.format === 'emom' || spec.format === 'intervals' || spec.format === 'deathby') && (
              <Text className="mt-1 text-xs text-dark-400" style={{ fontVariant: ['tabular-nums'] }}>{t('wod.live.total', { time: clockText(clock.elapsed) })}</Text>
            )}
          </>
        )}
      </View>

      {/* The movements; the one on now stands out */}
      <ScrollView className="flex-1 px-5" contentContainerClassName="gap-2 pb-4">
        {spec.format === 'fortime' && rounds > 1 && !counting && (
          <Text className="mb-1 text-center text-xs font-bold uppercase tracking-[1.4px] text-dark-300">
            {t('wod.live.round', { n: round + 1, of: rounds })}
          </Text>
        )}
        {spec.movements.map((m, i) => {
          const on = current == null || current === i
          const line = spec.format === 'deathby' ? `${interval} ${m.name}${m.weightKg ? ` · ${m.weightKg} kg` : ''}` : movementLine(m, spec, t, spec.scheme?.length ? round : undefined)
          return (
            <View key={i} className={`rounded-card border px-4 py-3 ${on && current != null ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-800'} ${on ? '' : 'opacity-40'}`}>
              <Text className="text-[17px] font-semibold text-dark-100">{line}</Text>
            </View>
          )
        })}
      </ScrollView>

      {/* What the thumb does */}
      {!counting && (
        <View className="gap-2 px-5 pt-2">
          {tappable && (
            <View className="flex-row items-center gap-3">
              <Pressable
                onPress={store.undoRound}
                disabled={taps === 0}
                accessibilityLabel={t('wod.live.undo')}
                className={`h-[72px] w-[72px] items-center justify-center rounded-card border border-dark-600 bg-dark-800 active:opacity-60 ${taps === 0 ? 'opacity-30' : ''}`}
              >
                <Text className="text-2xl font-bold text-dark-100">↶</Text>
              </Pressable>
              <Pressable onPress={tapRound} className="h-[72px] flex-1 flex-row items-center justify-center gap-3 rounded-card bg-brand-teal active:opacity-80">
                <Text className="text-xl font-extrabold text-black">{t('wod.live.roundDone')}</Text>
                <View className="rounded-full bg-black/15 px-3 py-1">
                  <Text className="text-lg font-extrabold text-black" style={{ fontVariant: ['tabular-nums'] }}>{taps}</Text>
                </View>
              </Pressable>
            </View>
          )}
          {spec.format === 'fortime' && (
            <Pressable onPress={() => store.end()} className="h-14 items-center justify-center rounded-card border border-brand-teal active:opacity-70">
              <Text className="text-base font-bold text-brand-teal">{t('wod.live.finish')}</Text>
            </Pressable>
          )}
          {spec.format === 'deathby' && (
            <Pressable onPress={() => store.end()} className="h-[72px] items-center justify-center rounded-card bg-brand-teal active:opacity-80">
              <Text className="text-lg font-extrabold text-black">{t('wod.live.failed')}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}
