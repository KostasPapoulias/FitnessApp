import DateTimePicker from '@react-native-community/datetimepicker'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { RangeBar, StepLine } from '../../../components/lifting/charts'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { techniqueRatios, techniqueVerdict } from '../../../lib/insights'
import { localDay } from '../../../lib/liftLog'
import { LIFT_BASES, LiftBase, MAX_NAME, maxSourceLabel } from '../../../lib/weightlifting'
import { parseNumber } from '../../../lib/workout'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * Your maxes and what they say about each other.
 *
 * - Each max with its date, where it came from (Tested: you entered it;
 *   Logged: from your sessions; Estimate: worked out from another max) and
 *   its history as steps.
 * - Add a max, dated in the past if you like. The newest one is the max your
 *   percentages use; sessions logged before keep the max they were logged
 *   against.
 * - Ratios: known maxes against the typical range for weightlifters, a
 *   guide, never a grade (rules in lib/insights.ts).
 *
 * Opened from a log card with `?add=SNATCH` (that base's form), or
 * `?own=<exerciseId>&name=` for a lift that uses its own max (presses, hinges).
 */
export default function Maxes() {
  const { t, intl } = useT()
  const params = useLocalSearchParams<{ add?: string; own?: string; name?: string }>()
  const summary = useWeightliftingStore((s) => s.summary)
  const lifts = useWeightliftingStore((s) => s.lifts)
  const [form, setForm] = useState<{ base: LiftBase | null; own: string | null } | null>(() =>
    params.own ? { base: null, own: params.own } : params.add ? { base: params.add as LiftBase, own: null } : null,
  )

  useFocusEffect(
    useCallback(() => {
      if (!useWeightliftingStore.getState().summary) void useWeightliftingStore.getState().load()
    }, []),
  )

  const fmt = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short' }) : ''

  const bestSingle = (name: string) => {
    const id = lifts.find((l) => l.name === name)?.id
    const singles = (summary?.bests ?? []).filter((b) => b.exerciseId === id && b.reps === 1)
    return singles.length ? Math.max(...singles.map((b) => b.weight)) : null
  }
  const ratios = summary
    ? techniqueRatios(summary.maxes, { snatch: bestSingle('Power Snatch'), clean: bestSingle('Power Clean') }, summary.experience ?? 'intermediate')
    : []
  const verdict = techniqueVerdict(ratios)

  return (
    <KeyboardAwareScrollView
      className="flex-1 bg-dark-900"
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
      contentContainerClassName="px-4 pb-12 pt-1"
    >
      <View className="overflow-hidden rounded-card bg-dark-800">
        {LIFT_BASES.map((b, i) => {
          const m = summary?.maxes[b]
          const history = summary?.maxHistory?.[b] ?? []
          const est = m?.source === 'estimate'
          return (
            <Pressable
              key={b}
              onPress={() => setForm({ base: b, own: null })}
              className={`flex-row items-center gap-3 px-4 py-2.5 active:opacity-60 ${i > 0 ? 'border-t border-dark-600' : ''}`}
            >
              <View className="min-w-0 flex-1">
                <Text className="text-[15px] text-dark-300">{t(MAX_NAME[b])}</Text>
                {m ? (
                  <Text className="text-[28px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                    {m.weight} <Text className="text-[15px] font-normal text-dark-300">kg{m.date ? ` · ${fmt(m.date)}` : ''}</Text>
                  </Text>
                ) : (
                  <Text className="mt-0.5 text-[15px] text-brand-teal">{t('max.add')}</Text>
                )}
              </View>
              {m && <StepLine points={history.map((p) => p.weight)} estimate={est} />}
              {m && (
                <View className={`rounded-full border px-2.5 py-0.5 ${est ? 'border-dashed border-dark-400' : m.source === 'logged' ? 'border-dark-500' : 'border-brand-teal'}`}>
                  <Text className={`text-xs font-medium ${est ? 'text-dark-300' : m.source === 'logged' ? 'text-dark-100' : 'text-brand-teal'}`}>
                    {t(maxSourceLabel(m.source))}
                  </Text>
                </View>
              )}
            </Pressable>
          )
        })}
        {!form && (
          <Pressable onPress={() => setForm({ base: 'SNATCH', own: null })} className="border-t border-dark-600 px-4 py-3.5 active:opacity-60">
            <Text className="text-[17px] font-semibold text-brand-teal">{t('max.addBtn')}</Text>
          </Pressable>
        )}
      </View>

      {form && (
        <MaxForm
          key={`${form.base}-${form.own}`}
          base={form.base}
          own={form.own}
          ownName={params.name ?? ''}
          onBase={(base) => setForm({ base, own: null })}
          onClose={() => {
            setForm(null)
            // Opened from a log card: back to it once the max is in
            if (params.add || params.own) router.back()
          }}
        />
      )}

      <Text className="mb-1 mt-7 text-[22px] font-bold text-dark-100">{t('max.ratios')}</Text>
      <Text className="mb-3 text-[13px] leading-[18px] text-dark-300">{t('max.ratiosHint')}</Text>
      {ratios.length === 0 ? (
        <View className="rounded-card bg-dark-800 p-4">
          <Text className="text-sm text-dark-300">{t('ins.needMaxes')}</Text>
        </View>
      ) : (
        <View className="overflow-hidden rounded-card bg-dark-800">
          {ratios.map((r, i) => (
            <View key={r.id} className={`px-4 py-3.5 ${i > 0 ? 'border-t border-dark-600' : ''}`}>
              <View className="mb-3 flex-row items-baseline justify-between">
                <Text className="flex-1 pr-2 text-[17px] font-semibold text-dark-100">{t(r.label)}</Text>
                <Text className="text-[22px] font-bold text-dark-100">
                  {r.value}% <Text className="text-[13px] font-normal text-dark-300">· {t('max.typical', { low: r.low, high: r.high })}</Text>
                </Text>
              </View>
              <RangeBar value={r.value} low={r.low} high={r.high} />
              <Text className={`mt-1.5 text-[13px] leading-[18px] ${r.status === 'ok' ? 'text-dark-300' : 'text-brand-orange'}`}>{t(r.meaning)}</Text>
            </View>
          ))}
        </View>
      )}
      {verdict && <Text className="mt-3 px-1 text-sm font-semibold text-dark-100">{t(verdict)}</Text>}
      <Text className="mt-2 px-1 text-xs leading-4 text-dark-300">{t('ins.caveat')}</Text>

      <Pressable onPress={() => router.push('/workout/wl-setup')} className="mt-6 items-center py-2">
        <Text className="text-sm font-semibold text-brand-teal">{t('max.setupLink')}</Text>
      </Pressable>
    </KeyboardAwareScrollView>
  )
}

/** Add a max: which one, kg, the day (past dates allowed); its history below */
function MaxForm({
  base, own, ownName, onBase, onClose,
}: {
  base: LiftBase | null
  own: string | null
  ownName: string
  onBase: (b: LiftBase) => void
  onClose: () => void
}) {
  const { t, intl } = useT()
  const colors = useThemeColors()
  const summary = useWeightliftingStore((s) => s.summary)
  const [kg, setKg] = useState('')
  const [day, setDay] = useState(localDay(new Date()))
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const history = base ? summary?.maxHistory?.[base] ?? [] : []
  const weight = parseNumber(kg, 'weight')
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short', year: '2-digit' }) : '—')

  const save = async () => {
    if (!weight || saving) return
    setSaving(true)
    try {
      await useWeightliftingStore.getState().addMax(own ? { exerciseId: own, weight, date: day } : { base: base!, weight, date: day, source: 'tested' })
      onClose()
    } catch (err) {
      Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
    } finally {
      setSaving(false)
    }
  }

  const remove = (id: string, w: number) =>
    Alert.alert(t('max.removeTitle', { kg: w }), t('max.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: () =>
          useWeightliftingStore.getState().deleteMax(id).catch((err) => Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline')))),
      },
    ])

  return (
    <View className="mt-4 rounded-card border border-dark-600 bg-dark-800 p-4">
      <Text className="text-[13px] uppercase tracking-[0.6px] text-dark-300">{t('max.formTitle')}</Text>

      {own ? (
        <Text className="mt-2 text-[17px] font-semibold text-dark-100">{t('max.ownFor', { lift: ownName })}</Text>
      ) : (
        <View className="mt-2 flex-row flex-wrap gap-1.5">
          {LIFT_BASES.map((b) => (
            <Pressable key={b} onPress={() => onBase(b)} className={`h-8 justify-center rounded-full border px-3 ${b === base ? 'border-brand-teal bg-brand-teal' : 'border-dark-500'}`}>
              <Text className={`text-[13px] ${b === base ? 'font-semibold text-black' : 'text-dark-100'}`}>{t(MAX_NAME[b])}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View className="mt-3 flex-row gap-2">
        <View className="flex-1 rounded-[10px] border border-dark-600 bg-dark-700 px-3 py-2">
          <Text className="text-xs text-dark-300">kg</Text>
          <TextInput
            value={kg}
            onChangeText={setKg}
            keyboardType="decimal-pad"
            autoFocus={!!own}
            placeholder="—"
            placeholderTextColor={colors.neutral[400]}
            accessibilityLabel={t('max.kg')}
            className="text-[20px] font-semibold text-dark-100"
          />
        </View>
        <Pressable onPress={() => setPicking((p) => !p)} className="flex-1 rounded-[10px] border border-dark-600 bg-dark-700 px-3 py-2 active:opacity-70">
          <Text className="text-xs text-dark-300">{t('max.date')}</Text>
          <Text className="text-[20px] font-semibold text-dark-100">{date.toLocaleDateString(intl, { day: 'numeric', month: 'short' })} ▾</Text>
        </Pressable>
      </View>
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

      {base && history.length > 0 && (
        <View className="mt-3">
          <Text className="text-[13px] leading-[18px] text-dark-300">
            {t('max.history', { lift: t(MAX_NAME[base]) })}{' '}
            {history.map((p, i) => (
              <Text key={i}>
                {i > 0 ? ' → ' : ''}
                <Text className="font-semibold text-dark-100">{p.weight}</Text> · {fmt(p.date)}
              </Text>
            ))}
          </Text>
          <Text className="mt-1 text-xs text-dark-300">{t('max.keepsPct')}</Text>
          {history.some((p) => p.id) && (
            <View className="mt-2 flex-row flex-wrap gap-1.5">
              {history.filter((p) => p.id).map((p) => (
                <Pressable key={p.id} onPress={() => remove(p.id!, p.weight)} className="flex-row items-center gap-1 rounded-full border border-dark-500 px-2.5 py-1">
                  <Text className="text-xs text-dark-100">{p.weight} · {fmt(p.date)}</Text>
                  <Text className="text-xs text-dark-300">✕</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      <View className="mt-4 flex-row gap-2">
        <Pressable onPress={onClose} className="h-11 flex-1 items-center justify-center rounded-btn bg-dark-600 active:opacity-80">
          <Text className="text-base font-semibold text-dark-100">{t('common.cancel')}</Text>
        </Pressable>
        <Pressable onPress={save} disabled={!weight || saving} className={`h-11 flex-1 items-center justify-center rounded-btn ${weight ? 'bg-brand-teal active:opacity-80' : 'bg-dark-600'}`}>
          <Text className={`text-base font-semibold ${weight ? 'text-black' : 'text-dark-300'}`}>{saving ? t('common.saving') : t('max.save')}</Text>
        </Pressable>
      </View>
    </View>
  )
}
