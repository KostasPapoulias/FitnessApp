import { useState } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { apiErrorMessage } from '../../lib/apiError'
import type { LogStats } from '../../lib/liftLog'
import { MAX_NAME } from '../../lib/weightlifting'
import type { LoggedSession } from '../../services/weightlifting.service'
import { useWeightliftingStore } from '../../store/useWeightliftingStore'
import { TrophyIcon } from '../icons'

/** What the log screen hands over when a session is saved */
export interface SavedInfo {
  day: string
  rpe: number | null
  stats: LogStats
  /** Lift names by exercise id, taken before the draft was cleared */
  names: Record<string, string>
  result: LoggedSession
}

/**
 * After saving: the session in numbers, the bests it beat, and, when a made
 * single went past a max the athlete set, "New snatch max?". Maxes never move
 * by themselves: percentages in later sessions follow the max, so the athlete
 * decides (a lucky single on a great day may not be the number to train from).
 */
export function SavedView({ info, onDone }: { info: SavedInfo; onDone: () => void }) {
  const { t, intl, num } = useT()
  const { result, stats } = info
  const [handled, setHandled] = useState<Record<string, 'updated' | 'skipped'>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const candidates = (result.maxCandidates ?? []).filter((c) => !handled[c.base])
  const beaten = result.prs.filter((p) => p.previous != null)
  const firsts = result.prs.filter((p) => p.previous == null && p.reps === 1)

  const [y, m, d] = info.day.split('-').map(Number)
  const date = new Date(y, m - 1, d).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })
  const short = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short' }) : '')

  const update = async (base: string, weight: number) => {
    setBusy(base)
    try {
      await useWeightliftingStore.getState().addMax({ base: base as never, weight, date: info.day, source: 'logged' })
      setHandled((h) => ({ ...h, [base]: 'updated' }))
    } catch (err) {
      Alert.alert(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
    } finally {
      setBusy(null)
    }
  }

  return (
    <ScrollView className="flex-1 bg-dark-900" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10 pt-6">
      <View className="items-center">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-teal/15">
          <Text className="text-3xl font-bold text-brand-teal">✓</Text>
        </View>
        <Text className="mt-3 text-[28px] font-bold text-dark-100">{t('log.saved')}</Text>
        <Text className="mt-1 text-[15px] text-dark-300">
          {date}{info.rpe != null ? ` · RPE ${num(info.rpe, info.rpe % 1 ? 1 : 0)}` : ''}
        </Text>
      </View>

      {candidates.map((c) => (
        <View key={c.base} className="mt-6 rounded-card border border-brand-teal/50 bg-dark-800 p-4">
          <Text className="text-[17px] font-semibold text-dark-100">{t('saved.newMax', { lift: t(MAX_NAME[c.base]).toLocaleLowerCase(intl) })}</Text>
          <View className="mt-1 flex-row items-baseline gap-1">
            <Text className="text-[34px] font-bold text-dark-100">{c.weight}</Text>
            <Text className="text-[17px] text-dark-300">kg</Text>
            <Text className="ml-2 text-[13px] text-dark-300">
              {c.previousDate ? t('saved.was', { kg: c.previous, date: short(c.previousDate) }) : t('saved.wasNoDate', { kg: c.previous })}
            </Text>
          </View>
          <Text className="mt-2 text-[13px] leading-[18px] text-dark-300">{t('saved.maxBody', { kg: c.weight })}</Text>
          <View className="mt-4 flex-row gap-2">
            <Pressable onPress={() => update(c.base, c.weight)} disabled={busy === c.base} className="h-11 flex-1 items-center justify-center rounded-btn bg-brand-teal active:opacity-80">
              <Text className="text-base font-semibold text-black">{busy === c.base ? t('common.saving') : t('saved.updateMax')}</Text>
            </Pressable>
            <Pressable onPress={() => setHandled((h) => ({ ...h, [c.base]: 'skipped' }))} className="h-11 flex-1 items-center justify-center rounded-btn bg-dark-600 active:opacity-80">
              <Text className="text-base font-semibold text-dark-100">{t('saved.notNow')}</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {Object.entries(handled).filter(([, v]) => v === 'updated').map(([base]) => (
        <Text key={base} className="mt-4 text-center text-[13px] font-semibold text-brand-teal">
          {t('saved.maxUpdated', { lift: t(MAX_NAME[base as keyof typeof MAX_NAME]) })}
        </Text>
      ))}

      {beaten.map((p, i) => (
        <View key={i} className="mt-4 flex-row items-center gap-3 rounded-card bg-dark-800 px-4 py-3.5">
          <View className="h-9 w-9 items-center justify-center rounded-full bg-brand-yellow/15">
            <TrophyIcon className="h-5 w-5 text-brand-yellow" />
          </View>
          <View className="flex-1">
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-yellow">{t('saved.pr')}</Text>
            <Text className="text-base font-semibold text-dark-100">
              {t('saved.prLine', { lift: info.names[p.exerciseId] ?? '', reps: p.reps, kg: p.weight })}{' '}
              <Text className="font-normal text-dark-300">{t('saved.prWas', { kg: p.previous! })}</Text>
            </Text>
          </View>
        </View>
      ))}
      {firsts.length > 0 && (
        <Text className="mt-3 text-center text-xs text-dark-300">
          {t('log.firstBests', { lifts: firsts.map((p) => `${info.names[p.exerciseId] ?? ''} ${p.weight}`).join(', ') })}
        </Text>
      )}

      <View className="mt-6 flex-row flex-wrap gap-2">
        {[
          { n: String(stats.reps), l: t('stat.reps') },
          { n: String(stats.heavy), l: t('stat.heavy') },
          { n: stats.avgIntensity != null ? `${stats.avgIntensity}%` : '—', l: t('stat.avg') },
          { n: `${stats.tonnage.toLocaleString(intl)} kg`, l: t('stat.tonnage') },
        ].map((s) => (
          <View key={s.l} className="min-w-[45%] flex-1 rounded-card bg-dark-800 p-3.5">
            <Text className="text-2xl font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{s.n}</Text>
            <Text className="text-[13px] text-dark-300">{s.l}</Text>
          </View>
        ))}
      </View>

      <Pressable onPress={onDone} className="mt-8 h-[52px] items-center justify-center rounded-card bg-brand-teal active:opacity-80">
        <Text className="text-[17px] font-semibold text-black">{t('common.done')}</Text>
      </Pressable>
    </ScrollView>
  )
}
