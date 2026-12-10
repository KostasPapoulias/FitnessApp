import DateTimePicker from '@react-native-community/datetimepicker'
import { router, Stack, useFocusEffect, useNavigation } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Keyboard, Platform, Pressable, ScrollView, Text, TextInput, TextInputInstance, View } from 'react-native'
import { KeyboardStickyView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useActionMenu } from '../../../components/lifting/ActionMenu'
import { FeelPicker, MarkDots } from '../../../components/lifting/bits'
import { SavedView, SavedInfo } from '../../../components/lifting/SavedView'
import { FabStack } from '../../../components/workout/FabStack'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import {
  bumpEntry, cardMax, cardName, complexShape, entryWeight, lastTime, localDay, LogLift, logStats, parseEntry,
  pctOf, rowText, suggestedRpe, totalSets,
} from '../../../lib/liftLog'
import { MAX_NAME } from '../../../lib/weightlifting'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { useLiftLogStore } from '../../../store/useLiftLogStore'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'
import { useAuthStore } from '../../../store/useAuthStore'

/**
 * Log a weightlifting session after training (or during it). One card per
 * lift or complex; type a row as "110x3x3" or "80%x2x3" and Return adds it.
 * Tap a row to mark a set missed (and why). It's a draft on the phone until
 * Save sends it in one go.
 *
 * How it's wired:
 * - The draft is useLiftLogStore (persisted); the rules are lib/liftLog.ts.
 * - What's being typed is local state here (`entries`, per card): it isn't
 *   part of the log until it's added.
 * - One keyboard bar (KeyboardStickyView) rides on top of the keyboard and
 *   acts on whichever card's field is focused (`focused`).
 * - The max for each card's % comes from the summary (useWeightliftingStore);
 *   cardMax() decides which max applies (same family only).
 */
export default function LiftLog() {
  const { t } = useT()
  const navigation = useNavigation()
  const lifts = useLiftLogStore((s) => s.lifts)
  const day = useLiftLogStore((s) => s.day)
  const rpe = useLiftLogStore((s) => s.rpe)
  const warmupFab = useLiftLogStore((s) => s.warmupFab)
  const summary = useWeightliftingStore((s) => s.summary)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<SavedInfo | null>(null)
  const [entries, setEntries] = useState<Record<string, string>>({})
  const [focused, setFocused] = useState<string | null>(null)
  const keyboard = useKeyboardVisible()
  const insets = useSafeAreaInsets()

  useFocusEffect(
    useCallback(() => {
      const wl = useWeightliftingStore.getState()
      if (!wl.summary || !wl.overview) void wl.loadAll()
    }, []),
  )

  const maxOf = useCallback((l: LogLift) => cardMax(l, summary).max?.weight ?? null, [summary])
  const stats = useMemo(() => logStats(lifts, maxOf), [lifts, maxOf])
  const sessionRpe = rpe ?? suggestedRpe(lifts)
  const sets = totalSets(lifts)

  const save = async () => {
    if (sets === 0 || saving) return
    setSaving(true)
    Keyboard.dismiss()
    // What the result screen shows, taken before the draft is cleared
    const info = { day, rpe: sessionRpe, stats, names: Object.fromEntries(lifts.flatMap((l) => (l.exercise ? [[l.exercise.id, cardName(l)]] : (l.parts ?? []).map((p) => [p.exercise.id, cardName({ ...l, parts: [p] })])))) }
    try {
      const result = await useLiftLogStore.getState().save(maxOf, sessionRpe)
      setEntries({})
      setSaved({ ...info, result })
      // Bests, maxes, the home and the body map now include this session
      void useWeightliftingStore.getState().loadAll()
      void useFatigueStore.getState().fetchFatigue()
    } catch (err) {
      Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
    } finally {
      setSaving(false)
    }
  }

  const cancel = () => {
    if (lifts.length === 0) return router.back()
    Alert.alert(t('log.leaveTitle'), t('log.leaveBody'), [
      { text: t('log.keepDraft'), onPress: () => router.back() },
      {
        text: t('log.discard'),
        style: 'destructive',
        onPress: () => {
          useLiftLogStore.getState().clear()
          router.back()
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ])
  }

  // Add what's typed in a card; false when it isn't a valid row
  const commit = (l: LogLift): boolean => {
    const e = parseEntry(entries[l.key] ?? '')
    if (!e) return false
    const weight = entryWeight(e, maxOf(l))
    if (weight == null) return false
    useLiftLogStore.getState().addRows(l.key, weight, e.reps, e.sets)
    setEntries((s) => ({ ...s, [l.key]: '' }))
    return true
  }

  const focusedLift = lifts.find((l) => l.key === focused) ?? null
  const type = (insert: string) => focusedLift && setEntries((s) => ({ ...s, [focusedLift.key]: (s[focusedLift.key] ?? '') + insert }))

  if (saved) {
    return (
      <>
        <Stack.Screen options={{ title: '', headerLeft: () => null, headerRight: () => null, headerBackVisible: false, gestureEnabled: false }} />
        <SavedView info={saved} onDone={() => (navigation.canGoBack() ? router.back() : router.replace('/workout/lifts'))} />
      </>
    )
  }

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          title: t('log.title'),
          headerBackVisible: false,
          gestureEnabled: false,
          headerLeft: () => (
            <Pressable onPress={cancel} hitSlop={10}>
              <Text className="text-[17px] text-brand-teal">{t('common.cancel')}</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={save} disabled={sets === 0 || saving} hitSlop={10}>
              <Text className={`text-[17px] font-bold ${sets === 0 ? 'text-dark-400' : 'text-brand-teal'}`}>
                {saving ? t('common.saving') : t('log.saveShort')}
              </Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerClassName="px-4 pt-1"
        contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}
      >
        <DayPill />

        <View className="mt-4 gap-3">
          {lifts.map((l, i) => (
            <LogCard
              key={l.key}
              lift={l}
              first={i === 0}
              last={i === lifts.length - 1}
              entry={entries[l.key] ?? ''}
              onEntry={(v) => setEntries((s) => ({ ...s, [l.key]: v }))}
              onFocus={() => setFocused(l.key)}
              onBlur={() => setFocused((f) => (f === l.key ? null : f))}
              onSubmit={() => commit(l)}
            />
          ))}
        </View>

        {lifts.length === 0 && (
          <Text className="mx-2 mb-1 mt-2 text-center text-sm leading-5 text-dark-300">{t('log.empty')}</Text>
        )}

        <View className="mt-3 flex-row gap-2">
          <Pressable onPress={() => router.push('/workout/wl-pick')} className="h-[50px] flex-1 items-center justify-center rounded-card border-[1.5px] border-dashed border-dark-500 active:opacity-60">
            <Text className="text-base font-semibold text-brand-teal">{t('log.addLiftBtn')}</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              useLiftLogStore.getState().complexReset()
              router.push('/workout/wl-complex')
            }}
            className="h-[50px] flex-1 items-center justify-center rounded-card border-[1.5px] border-dashed border-dark-500 active:opacity-60"
          >
            <Text className="text-base font-semibold text-brand-teal">{t('log.addComplex')}</Text>
          </Pressable>
        </View>

        {lifts.length > 0 && <SessionSection suggested={suggestedRpe(lifts)} />}
      </ScrollView>

      {/* The session in numbers; out of the way while typing */}
      {!keyboard && lifts.length > 0 && (
        <View className="absolute bottom-0 left-0 right-0 flex-row items-center justify-center gap-1.5 border-t border-dark-600 bg-dark-800 pt-3.5" style={{ paddingBottom: insets.bottom + 10 }}>
          <Text className="text-[15px] text-dark-300">
            {t('log.statsBar', { lifts: stats.lifts, reps: stats.reps })}
          </Text>
          <Text className="text-[15px] text-dark-300">·</Text>
          <Text className="text-[15px] font-bold text-brand-teal">{stats.heavy}</Text>
          <Text className="text-[15px] text-dark-300">{t('log.atHeavy')}</Text>
        </View>
      )}

      {!keyboard && warmupFab && (
        <FabStack
          fabs={[{
            key: 'warmup', glyph: '🔥', label: t('log.warmup'),
            onPress: () => router.push('/workout/wl-warmup-ref'),
            // Long-press: hide it (it can come back from the weightlifting home)
            onLongPress: () =>
              Alert.alert(t('log.hideWarmup'), t('log.hideWarmupBody'), [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('log.hide'), onPress: () => useLiftLogStore.getState().setWarmupFab(false) },
              ]),
          }]}
        />
      )}

      {/* The keyboard's own bar: ×, %, +2.5 and Add row for the focused card */}
      {focusedLift && (
        <KeyboardStickyView offset={{ opened: 0, closed: 200 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <View className="flex-row items-center gap-2 border-t border-dark-600 bg-dark-800 px-3 py-2">
            <KeyButton label="×" onPress={() => type('x')} accessibilityLabel={t('kb.times')} />
            <KeyButton label="%" onPress={() => type('%')} accessibilityLabel={t('kb.percent')} />
            <KeyButton
              label="+2.5"
              onPress={() =>
                setEntries((s) => ({
                  ...s,
                  [focusedLift.key]: bumpEntry(s[focusedLift.key] ?? '', focusedLift.rows[focusedLift.rows.length - 1], maxOf(focusedLift)),
                }))
              }
            />
            <View className="flex-1" />
            <Pressable onPress={() => commit(focusedLift)} className="rounded-btn bg-brand-teal px-4 py-2 active:opacity-80">
              <Text className="text-[15px] font-semibold text-black">{t('kb.addRow')}</Text>
            </Pressable>
            <Pressable onPress={() => Keyboard.dismiss()} hitSlop={8} className="px-1">
              <Text className="text-[15px] font-semibold text-brand-teal">{t('common.done')}</Text>
            </Pressable>
          </View>
        </KeyboardStickyView>
      )}
    </View>
  )
}

/** "Today, Thu 10 Dec ▾": opens the date picker; never the future */
function DayPill() {
  const { t, intl } = useT()
  const day = useLiftLogStore((s) => s.day)
  const todayStr = localDay(new Date())
  const setDay = useLiftLogStore((s) => s.setDay)
  const [picking, setPicking] = useState(false)
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const label = date.toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const text = day === todayStr ? t('log.todayDate', { date: label }) : day === localDay(yesterday) ? t('log.yesterdayDate', { date: label }) : label
  return (
    <View className="items-center">
      <Pressable onPress={() => setPicking((p) => !p)} className="h-[34px] flex-row items-center gap-1.5 rounded-full border border-dark-600 bg-dark-800 px-3.5 active:opacity-70">
        <Text className="text-[15px] text-dark-100">{text}</Text>
        <Text className="text-xs text-dark-300">▾</Text>
      </Pressable>
      {picking && (
        <DateTimePicker
          value={date}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          maximumDate={new Date()}
          onChange={(event, picked) => {
            if (Platform.OS !== 'ios' || event.type !== 'set' || picked) setPicking(false)
            if (event.type === 'set' && picked) setDay(localDay(picked))
          }}
        />
      )}
    </View>
  )
}

function KeyButton({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} className="h-9 min-w-[44px] items-center justify-center rounded-lg bg-dark-600 px-3 active:opacity-60">
      <Text className="text-[17px] font-semibold text-dark-100">{label}</Text>
    </Pressable>
  )
}

/** True while the keyboard is up */
function useKeyboardVisible() {
  const [visible, setVisible] = useState(Keyboard.isVisible())
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true))
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return visible
}

/** One lift or complex: its % base, rows, the entry field, last time, feel */
function LogCard({
  lift, first, last, entry, onEntry, onFocus, onBlur, onSubmit,
}: {
  lift: LogLift
  first: boolean
  last: boolean
  entry: string
  onEntry: (v: string) => void
  onFocus: () => void
  onBlur: () => void
  onSubmit: () => boolean
}) {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const summary = useWeightliftingStore((s) => s.summary)
  const overview = useWeightliftingStore((s) => s.overview)
  const [menu, openMenu] = useActionMenu()
  const input = useRef<TextInputInstance>(null)
  const store = useLiftLogStore.getState()

  const cm = cardMax(lift, summary)
  const max = cm.max?.weight ?? null
  const est = cm.max?.source === 'estimate'
  const baseName = cm.base ? t(MAX_NAME[cm.base]) : cardName(lift)
  const parsed = parseEntry(entry)
  const previewKg = parsed ? entryWeight(parsed, max) : null
  const previous = lastTime(lift, overview)

  const addMax = () =>
    router.push({ pathname: '/workout/wl-maxes', params: cm.base ? { add: cm.base } : { own: cm.exerciseId ?? '', name: cardName(lift) } })

  const onChip = () => {
    if (cm.options.length > 1) {
      openMenu(t('log.menuBase'), cm.options.map((b) => ({
        label: `${t(MAX_NAME[b])}${summary?.maxes[b] ? ` · ${summary.maxes[b]!.weight} kg` : ''}`,
        onPress: () => store.setBase(lift.key, b),
      })))
    } else {
      addMax()
    }
  }

  const more = () =>
    openMenu(cardName(lift), [
      { label: t('log.menuNote'), onPress: () => store.setNote(lift.key, lift.note, true) },
      ...(first ? [] : [{ label: t('log.menuUp'), onPress: () => store.moveLift(lift.key, -1) }]),
      ...(last ? [] : [{ label: t('log.menuDown'), onPress: () => store.moveLift(lift.key, 1) }]),
      ...(cm.options.length > 1 ? [{ label: t('log.menuBase'), onPress: onChip }] : []),
      {
        label: t('common.remove'),
        destructive: true,
        onPress: () =>
          lift.rows.length === 0
            ? store.removeLift(lift.key)
            : Alert.alert(t('log.removeLift', { name: cardName(lift) }), undefined, [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('common.remove'), style: 'destructive', onPress: () => store.removeLift(lift.key) },
              ]),
      },
    ])

  return (
    <View className="gap-2.5 rounded-card bg-dark-800 px-4 pb-4 pt-3.5">
      {menu}
      <View className="flex-row items-start gap-2">
        <View className="min-w-0 flex-1">
          <Text className="text-[17px] font-semibold leading-[22px] text-dark-100">{cardName(lift)}</Text>
          {lift.parts && <Text className="mt-0.5 text-[13px] text-dark-300">{t('log.complexSub', { shape: complexShape(lift.parts) })}</Text>}
        </View>
        <Pressable onPress={onChip} className="h-[26px] max-w-[180px] justify-center rounded-full bg-brand-teal/10 px-2.5 active:opacity-60">
          <Text numberOfLines={1} className="text-[13px] font-medium text-brand-teal">
            {max ? (est ? t('log.pctOfEst', { lift: baseName, kg: max }) : t('log.pctOf', { lift: baseName, kg: max })) : t('log.addMaxChip')}
          </Text>
        </Pressable>
        <Pressable onPress={more} hitSlop={8} accessibilityLabel={t('log.more')} className="h-[26px] w-[30px] items-center justify-center">
          <Text className="text-lg font-bold leading-5 text-dark-300">⋯</Text>
        </Pressable>
      </View>

      {lift.rows.length > 0 && (
        <View>
          <View className="flex-row border-b border-dark-600 pb-1.5">
            <Text className="w-[60px] text-[11px] uppercase tracking-[0.5px] text-dark-300">{t('log.colKg')}</Text>
            <Text className="flex-1 text-[11px] uppercase tracking-[0.5px] text-dark-300">{t('log.colShape')}</Text>
            <Text className="w-12 text-right text-[11px] uppercase tracking-[0.5px] text-dark-300">%</Text>
            <Text className="w-[68px] text-right text-[11px] uppercase tracking-[0.5px] text-dark-300">{t('log.colMade')}</Text>
          </View>
          {lift.rows.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => {
                Keyboard.dismiss()
                router.push({ pathname: '/workout/wl-set', params: { key: lift.key, row: r.id, set: String(Math.max(0, r.marks.findIndex((m) => m.made < r.reps))) } })
              }}
              className="h-11 flex-row items-center border-b border-dark-600 active:opacity-60"
            >
              <Text className="w-[60px] text-2xl font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{r.weight}</Text>
              <Text className="flex-1 text-[17px] font-medium text-dark-100">× {r.reps}{r.sets > 1 ? ` × ${r.sets}` : ''}</Text>
              <Text className="w-12 text-right text-[15px] text-dark-300">{max ? `${pctOf(r.weight, max)}%` : '—'}</Text>
              <View className="w-[68px]">
                <MarkDots marks={r.marks} reps={r.reps} />
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <View className="gap-1.5">
        <TextInput
          ref={input}
          value={entry}
          onChangeText={onEntry}
          onFocus={onFocus}
          onBlur={onBlur}
          onSubmitEditing={() => {
            onSubmit()
          }}
          submitBehavior="submit"
          returnKeyType="next"
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
          autoCorrect={false}
          autoCapitalize="none"
          placeholder={t('log.entryHint')}
          placeholderTextColor={colors.neutral[400]}
          accessibilityLabel={t('log.entryLabel', { lift: cardName(lift) })}
          className="h-[46px] rounded-[10px] border border-dark-600 bg-dark-700 px-3 text-[17px] font-semibold text-dark-100 focus:border-brand-teal"
        />
        {parsed && previewKg != null && (
          <Text className="pl-0.5 text-sm text-brand-teal">
            → <Text className="font-semibold">{t('log.preview', { kg: previewKg, shape: `${parsed.reps}${parsed.sets > 1 ? ` × ${parsed.sets}` : ''}` })}{max ? ` · ${pctOf(previewKg, max)}%` : ''}</Text>
            <Text className="text-dark-300"> · {t('log.returnToAdd')}</Text>
          </Text>
        )}
        {parsed && previewKg == null && <Text className="pl-0.5 text-[13px] text-brand-orange">{t('log.needMax')}</Text>}
        {!max && lift.rows.length === 0 && !parsed && <Text className="pl-0.5 text-xs leading-4 text-dark-300">{t('log.noMaxHint')}</Text>}
      </View>

      <View className="flex-row items-center gap-3">
        <Pressable
          onPress={() => (lift.rows.length > 0 ? store.sameAgain(lift.key) : input.current?.focus())}
          className="h-8 justify-center rounded-full border border-dark-500 px-3 active:opacity-60"
        >
          <Text className="text-sm font-medium text-dark-100">{lift.rows.length > 0 ? t('log.sameAgain') : t('log.row')}</Text>
        </Pressable>
        {previous && (
          <Pressable
            onPress={() =>
              lift.rows.length === 0
                ? store.copyRows(lift.key, previous.rows)
                : Alert.alert(t('log.copyReplace'), undefined, [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('log.copy'), onPress: () => store.copyRows(lift.key, previous.rows) },
                  ])
            }
            className="min-w-0 flex-1 active:opacity-60"
          >
            <Text numberOfLines={2} className="text-[13px] leading-[17px] text-brand-teal">
              {t('log.copyLast', {
                date: new Date(previous.date).toLocaleDateString(intl, { day: 'numeric', month: 'short' }),
                rows: previous.rows.slice(-3).map(rowText).join(', '),
              })}
            </Text>
          </Pressable>
        )}
      </View>

      {(lift.noteOpen || lift.note.length > 0) && (
        <TextInput
          value={lift.note}
          onChangeText={(v) => store.setNote(lift.key, v)}
          placeholder={t('log.liftNotePlaceholder')}
          placeholderTextColor={colors.neutral[400]}
          multiline
          maxLength={500}
          className="min-h-[44px] rounded-[10px] bg-dark-700 px-3 py-2.5 text-[15px] text-dark-100"
        />
      )}

      <View className="gap-1.5">
        <Text className="text-[13px] text-dark-300">{t('log.feel')}</Text>
        <FeelPicker value={lift.feel} onChange={(f) => store.setFeel(lift.key, f)} />
      </View>
    </View>
  )
}

/** Session RPE (suggested from how the lifts felt), bodyweight, a note */
function SessionSection({ suggested }: { suggested: number | null }) {
  const { t, num } = useT()
  const colors = useThemeColors()
  const rpe = useLiftLogStore((s) => s.rpe)
  const bodyweight = useLiftLogStore((s) => s.bodyweight)
  const note = useLiftLogStore((s) => s.note)
  const profileWeight = useAuthStore((s) => s.user?.profile?.weight ?? null)
  const [bwText, setBwText] = useState(bodyweight != null ? String(bodyweight) : '')
  const { setSession } = useLiftLogStore.getState()
  const shown = rpe ?? suggested
  const step = (d: number) => setSession({ rpe: Math.max(1, Math.min(10, (shown ?? 7) + d)) })

  return (
    <View className="mt-5 rounded-card bg-dark-800 px-4 pb-1.5 pt-3.5">
      <Text className="mb-1 text-[17px] font-semibold text-dark-100">{t('log.session')}</Text>

      <View className="min-h-[56px] flex-row items-center justify-between">
        <View>
          <Text className="text-base text-dark-100">{t('log.rpe')}</Text>
          <Text className="text-[13px] text-dark-300">{rpe != null ? t('log.rpeYours') : suggested != null ? t('log.rpeFrom') : t('log.rpeNone')}</Text>
        </View>
        <View className="h-9 flex-row items-center rounded-[10px] bg-dark-700">
          <Pressable onPress={() => step(-0.5)} accessibilityLabel={t('log.rpeDown')} className="h-9 w-10 items-center justify-center">
            <Text className="text-xl text-dark-100">−</Text>
          </Pressable>
          <Text className="w-10 text-center text-xl font-bold text-dark-100">{shown != null ? num(shown, shown % 1 ? 1 : 0) : '—'}</Text>
          <Pressable onPress={() => step(0.5)} accessibilityLabel={t('log.rpeUp')} className="h-9 w-10 items-center justify-center">
            <Text className="text-xl text-dark-100">+</Text>
          </Pressable>
        </View>
      </View>

      <View className="min-h-[52px] flex-row items-center justify-between border-t border-dark-600">
        <Text className="text-base text-dark-100">
          {t('log.bodyweight')} <Text className="text-[13px] text-dark-300">{t('log.optional')}</Text>
        </Text>
        <View className="flex-row items-center gap-1">
          <TextInput
            value={bwText}
            onChangeText={(v) => {
              setBwText(v)
              const n = Number(v.replace(',', '.'))
              setSession({ bodyweight: v.trim() && Number.isFinite(n) && n >= 20 && n <= 300 ? n : null })
            }}
            keyboardType="decimal-pad"
            placeholder={profileWeight ? String(profileWeight) : '—'}
            placeholderTextColor={colors.neutral[400]}
            accessibilityLabel={t('log.bodyweight')}
            className="min-w-[56px] text-right text-[17px] font-semibold text-dark-100"
          />
          <Text className="text-[17px] text-dark-300">kg</Text>
        </View>
      </View>

      <View className="gap-1.5 border-t border-dark-600 py-3">
        <Text className="text-base text-dark-100">
          {t('log.note')} <Text className="text-[13px] text-dark-300">{t('log.optional')}</Text>
        </Text>
        <TextInput
          value={note}
          onChangeText={(v) => setSession({ note: v })}
          placeholder={t('log.notePlaceholder')}
          placeholderTextColor={colors.neutral[400]}
          multiline
          maxLength={1000}
          className="min-h-[56px] rounded-[10px] bg-dark-700 px-3 py-2.5 text-[15px] text-dark-100"
        />
      </View>
    </View>
  )
}

