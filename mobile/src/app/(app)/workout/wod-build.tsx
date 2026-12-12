import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Alert, Pressable, Switch, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '../../../components/Button'
import { PlusIcon, TrashIcon } from '../../../components/icons'
import { ChoicePills, MiniNumber, NumStep, SectionTitle, specLine } from '../../../components/wod/bits'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { clockText, FORMAT_HINT, FORMAT_LABEL, parseScheme, specProblem, WOD_FORMATS, WodMovement, withFormat } from '../../../lib/wod'
import { wodService } from '../../../services/wod.service'
import { useWodStore } from '../../../store/useWodStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * Build a WOD, or look one over before doing it: name, format, the format's
 * timing, and the movements. Then either
 *   - Start live: the clock runs in the app (wod-live), or
 *   - Log result: it was done already, just enter the score (wod-result).
 *
 * Everything edits useWodStore.draft straight away, so nothing is lost when
 * the picker opens on top or the app is closed. "Save" keeps it in My WODs
 * (or updates the saved one); benchmarks are fixed, so they have no Save.
 */
export default function WodBuild() {
  const { t } = useT()
  const colors = useThemeColors()
  const insets = useSafeAreaInsets()
  const draft = useWodStore((s) => s.draft)
  const [saving, setSaving] = useState(false)
  if (!draft) return null
  const { spec } = draft
  const store = useWodStore.getState()
  const problem = specProblem(spec)
  const canSave = !draft.benchmark && !problem && (!draft.wodId || draft.edited)

  const save = async () => {
    setSaving(true)
    try {
      const name = draft.name.trim() || specLine(spec, t)
      const saved = draft.wodId
        ? await wodService.update(draft.wodId, { name, spec })
        : await wodService.save({ name, spec, source: draft.source })
      store.open({ ...draft, name, wodId: saved.id })
      void store.loadLibrary()
    } catch (e) {
      Alert.alert(apiErrorMessage(e, t('wod.saveFailed'), t('common.offline')))
    } finally {
      setSaving(false)
    }
  }

  const go = (to: 'live' | 'log') => {
    if (problem) {
      Alert.alert(t(problem))
      return
    }
    if (to === 'live') {
      store.start()
      router.push('/workout/wod-live')
    } else {
      store.cancelRun()
      router.push('/workout/wod-result')
    }
  }

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen
        options={{
          title: draft.benchmark ? draft.name : draft.wodId ? t('wod.editTitle') : t('wod.new'),
          headerRight: () =>
            draft.benchmark ? null : saving ? (
              <ActivityIndicator color={colors.teal} />
            ) : (
              <Pressable onPress={save} disabled={!canSave} hitSlop={8} accessibilityRole="button">
                <Text className={`text-[17px] font-semibold ${canSave ? 'text-brand-teal' : 'text-dark-400'}`}>
                  {draft.wodId && !draft.edited ? t('wod.saved') : t('common.save')}
                </Text>
              </Pressable>
            ),
        }}
      />
      <KeyboardAwareScrollView
        className="flex-1"
        contentContainerClassName="px-5 pb-8 pt-3"
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
      >
        {/* Read by a model off a photo: it can misread a number */}
        {draft.source === 'photo' && !draft.edited && (
          <Text className="mb-3 rounded-btn border border-brand-teal/40 bg-brand-teal/10 px-3 py-2 text-xs leading-relaxed text-dark-100">
            {t('wod.scanCheck')}
          </Text>
        )}
        {draft.benchmark ? (
          <Text className="text-xs leading-relaxed text-dark-300">{t('wod.benchmarkNote')}</Text>
        ) : (
          <TextInput
            value={draft.name}
            onChangeText={store.setName}
            placeholder={t('wod.namePlaceholder')}
            placeholderTextColor={colors.neutral[400]}
            maxLength={120}
            returnKeyType="done"
            className="rounded-btn border border-dark-600 bg-dark-800 px-4 py-3 text-[17px] font-semibold text-dark-100"
          />
        )}

        <SectionTitle>{t('wod.format')}</SectionTitle>
        <ChoicePills
          options={WOD_FORMATS}
          value={spec.format}
          onChange={(f) => f !== spec.format && store.replaceSpec(withFormat(spec, f))}
          label={(f) => t(FORMAT_LABEL[f])}
        />
        <Text className="mt-2 text-xs leading-relaxed text-dark-400">{t(FORMAT_HINT[spec.format])}</Text>

        <View className="mt-3 rounded-card border border-dark-600 bg-dark-800 px-4 py-1">
          <Timing />
        </View>

        <SectionTitle>{t('wod.movements')}</SectionTitle>
        <View className="gap-2">
          {spec.movements.map((m, i) => (
            <MovementCard key={i} index={i} movement={m} count={spec.movements.length} />
          ))}
        </View>
        <Pressable
          onPress={() => router.push('/workout/wod-pick')}
          className="mt-2 flex-row items-center justify-center gap-2 rounded-card border border-dashed border-dark-500 py-3.5 active:opacity-70"
        >
          <PlusIcon className="h-4 w-4 text-brand-teal" />
          <Text className="text-sm font-semibold text-brand-teal">{t('wod.addMovement')}</Text>
        </Pressable>
      </KeyboardAwareScrollView>

      <View className="gap-2 border-t border-dark-600 bg-dark-900 px-5 pt-3" style={{ paddingBottom: insets.bottom + 10 }}>
        <Button label={t('wod.startLive')} onPress={() => go('live')} disabled={!!problem} />
        <Button label={t('wod.logResult')} onPress={() => go('log')} disabled={!!problem} variant="secondary" />
      </View>
    </View>
  )
}

/** The format's numbers: cap, rounds or rep scheme, interval, work / rest */
function Timing() {
  const { t } = useT()
  const spec = useWodStore((s) => s.draft!.spec)
  const setSpec = useWodStore.getState().setSpec
  const minutes = (s: number) => (s ? t('wod.unit.min', { n: s / 60 }) : t('wod.noCap'))
  const secs = (s: number) => (s < 60 ? t('wod.unit.sec', { n: s }) : clockText(s))

  switch (spec.format) {
    case 'amrap':
      return <NumStep label={t('wod.timeCap')} value={spec.capSec ?? 0} onChange={(v) => setSpec({ capSec: v })} step={60} min={60} max={3 * 3600} show={minutes} />
    case 'fortime':
      return (
        <>
          {!spec.scheme?.length && (
            <NumStep label={t('wod.rounds')} value={spec.rounds ?? 1} onChange={(v) => setSpec({ rounds: v })} min={1} max={100} />
          )}
          <SchemeField />
          <NumStep label={t('wod.timeCap')} value={spec.capSec ?? 0} onChange={(v) => setSpec({ capSec: v || null })} step={60} max={3 * 3600} show={minutes} />
        </>
      )
    case 'emom':
      return (
        <>
          <NumStep label={t('wod.every')} value={spec.intervalSec ?? 60} onChange={(v) => setSpec({ intervalSec: v })} step={15} min={15} max={600} show={secs} />
          <NumStep label={t('wod.intervals')} value={spec.rounds ?? 10} onChange={(v) => setSpec({ rounds: v })} min={1} max={200} />
          {spec.movements.length > 1 && (
            <View className="flex-row items-center justify-between py-2">
              <View className="flex-1 pr-3">
                <Text className="text-[15px] text-dark-100">{t('wod.alternate')}</Text>
                <Text className="text-xs text-dark-400">{t('wod.alternateSub')}</Text>
              </View>
              <Switch value={!!spec.alternate} onValueChange={(v) => setSpec({ alternate: v })} />
            </View>
          )}
        </>
      )
    case 'intervals':
      return (
        <>
          <NumStep label={t('wod.work')} value={spec.workSec ?? 20} onChange={(v) => setSpec({ workSec: v })} step={5} min={5} max={1800} show={secs} />
          <NumStep label={t('wod.rest')} value={spec.restSec ?? 10} onChange={(v) => setSpec({ restSec: v })} step={5} max={1800} show={secs} />
          <NumStep label={t('wod.intervals')} value={spec.rounds ?? 8} onChange={(v) => setSpec({ rounds: v })} min={1} max={200} />
        </>
      )
    case 'deathby':
      return (
        <>
          <NumStep label={t('wod.every')} value={spec.intervalSec ?? 60} onChange={(v) => setSpec({ intervalSec: v })} step={15} min={15} max={600} show={secs} />
          <NumStep label={t('wod.timeCap')} value={spec.capSec ?? 0} onChange={(v) => setSpec({ capSec: v || null })} step={60} max={3 * 3600} show={minutes} />
        </>
      )
  }
}

/** "21-15-9": every movement's reps per round. Empty = the same reps each round */
function SchemeField() {
  const { t } = useT()
  const colors = useThemeColors()
  const scheme = useWodStore((s) => s.draft!.spec.scheme)
  const [text, setText] = useState<string | null>(null)
  const shown = scheme?.join('-') ?? ''
  const commit = () => {
    if (text == null) return
    const parsed = parseScheme(text)
    useWodStore.getState().setSpec(parsed ? { scheme: parsed, rounds: parsed.length } : { scheme: null })
    setText(null)
  }
  return (
    <View className="flex-row items-center justify-between py-2">
      <View className="flex-1 pr-3">
        <Text className="text-[15px] text-dark-100">{t('wod.scheme')}</Text>
        <Text className="text-xs text-dark-400">{t('wod.schemeSub')}</Text>
      </View>
      <TextInput
        value={text ?? shown}
        onChangeText={setText}
        onFocus={() => setText(shown)}
        onBlur={commit}
        onSubmitEditing={commit}
        placeholder="21-15-9"
        placeholderTextColor={colors.neutral[500]}
        keyboardType="numbers-and-punctuation"
        returnKeyType="done"
        className="w-[120px] rounded-lg bg-dark-700 px-3 py-2 text-center text-[15px] font-bold text-dark-100"
      />
    </View>
  )
}

function MovementCard({ index, movement: m, count }: { index: number; movement: WodMovement; count: number }) {
  const { t } = useT()
  const colors = useThemeColors()
  const scheme = useWodStore((s) => s.draft!.spec.scheme)
  const store = useWodStore.getState()
  const patch = (p: Partial<WodMovement>) => store.updateMovement(index, p)
  return (
    <View className="rounded-card border border-dark-600 bg-dark-800 px-3.5 py-3">
      <View className="mb-2.5 flex-row items-center gap-2">
        <Text className="w-5 text-sm font-bold text-dark-400">{index + 1}</Text>
        {m.exerciseId ? (
          <Text className="flex-1 text-[15px] font-semibold text-dark-100" numberOfLines={1}>{m.name}</Text>
        ) : (
          <TextInput
            value={m.name}
            onChangeText={(name) => patch({ name })}
            maxLength={120}
            className="flex-1 p-0 text-[15px] font-semibold text-dark-100"
          />
        )}
        {!m.exerciseId && <Text className="text-[10px] font-bold uppercase text-dark-400">{t('wod.textOnly')}</Text>}
        <SmallButton label="↑" onPress={() => store.moveMovement(index, -1)} disabled={index === 0} />
        <SmallButton label="↓" onPress={() => store.moveMovement(index, 1)} disabled={index === count - 1} />
        <Pressable onPress={() => store.removeMovement(index)} hitSlop={6} accessibilityLabel={t('wod.remove')} className="p-1 active:opacity-60">
          <TrashIcon className="h-4 w-4 text-dark-300" />
        </Pressable>
      </View>
      <View className="flex-row gap-1.5">
        <MiniNumber label={t('wod.unit.reps')} value={scheme?.length ? null : m.reps} onChange={(reps) => patch({ reps })} placeholder={scheme?.length ? scheme.join('-') : undefined} />
        <MiniNumber label="kg" value={m.weightKg} onChange={(weightKg) => patch({ weightKg })} decimals />
        <MiniNumber label="m" value={m.distanceM} onChange={(distanceM) => patch({ distanceM })} />
        <MiniNumber label={t('wod.unit.calShort')} value={m.calories} onChange={(calories) => patch({ calories })} />
      </View>
      <TextInput
        value={m.note ?? ''}
        onChangeText={(note) => patch({ note })}
        placeholder={t('wod.notePlaceholder')}
        placeholderTextColor={colors.neutral[500]}
        maxLength={200}
        className="mt-2 p-0 text-xs text-dark-200"
      />
    </View>
  )
}

function SmallButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={4} className={`h-7 w-7 items-center justify-center rounded-md bg-dark-700 active:opacity-60 ${disabled ? 'opacity-30' : ''}`}>
      <Text className="text-sm font-bold text-dark-100">{label}</Text>
    </Pressable>
  )
}
