import { Stack, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { TrophyIcon } from '../../../components/icons'
import { useT } from '../../../i18n'
import { MISS_LABEL, MissReason, RECEIVE_LABEL, Receive } from '../../../lib/weightlifting'
import { Best, LiftHistory, weightliftingService } from '../../../services/weightlifting.service'
import { useWeightliftingStore } from '../../../store/useWeightliftingStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * One lift's story: the bests per receive and rep count, then every session
 * with what was lifted, what was made, how it was received when not as
 * planned, why misses happened, and which sets were PRs at the time.
 * "When did I last hit 85?" is answered here.
 */
export default function LiftHistoryScreen() {
  const { t } = useT()
  const { teal } = useThemeColors()
  const { exerciseId, name } = useLocalSearchParams<{ exerciseId: string; name?: string }>()
  // How the lift is meant to be received: sets caught another way are labelled
  const planned = useWeightliftingStore((s) => s.lifts.find((l) => l.id === exerciseId)?.liftMeta?.receive ?? null)
  const [data, setData] = useState<LiftHistory | null>(null)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(
    () =>
      weightliftingService
        .getLiftHistory(exerciseId)
        .then((d) => {
          setData(d)
          setError(false)
        })
        .catch(() => setError(true)),
    [exerciseId],
  )

  useEffect(() => {
    void load()
  }, [load])

  return (
    <View className="flex-1 bg-dark-900">
      <Stack.Screen options={{ title: name ?? '' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="px-5 pb-8 pt-2"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load().finally(() => setRefreshing(false))
            }}
            tintColor={teal}
          />
        }
      >
        {!data && !error && <ActivityIndicator className="mt-10" color={teal} />}
        {error && !data && (
          <Pressable onPress={load} className="rounded-card border border-brand-red/30 bg-dark-800 p-4">
            <Text className="text-sm text-dark-100">{t('wl.loadError')}</Text>
            <Text className="mt-1 text-xs text-brand-teal">{t('common.tryAgain')}</Text>
          </Pressable>
        )}
        {data && <Bests bests={data.bests} planned={planned} />}
        {data && <Sessions sessions={data.sessions} planned={planned} />}
      </ScrollView>
    </View>
  )
}

/** A variant key ('floor|power') as a label: how it was received, or "As planned" */
function useVariantLabel(planned: string | null) {
  const { t } = useT()
  return (variant: string) => {
    const receive = variant.split('|')[1] || null
    return !receive || receive === planned ? t('wl.classic') : t(RECEIVE_LABEL[receive as Receive])
  }
}

function Bests({ bests, planned }: { bests: Best[]; planned: string | null }) {
  const { t, intl } = useT()
  const label = useVariantLabel(planned)
  if (bests.length === 0) return null

  // One row per variant, its rep maxes side by side; classic first
  const byVariant = new Map<string, Best[]>()
  for (const b of bests) byVariant.set(b.variant, [...(byVariant.get(b.variant) ?? []), b])
  // As planned first, then the other ways it was received
  const variants = [...byVariant.keys()].sort((a, b) => {
    const asPlanned = (v: string) => label(v) === t('wl.classic')
    return Number(asPlanned(b)) - Number(asPlanned(a)) || a.localeCompare(b)
  })

  return (
    <View className="mb-6">
      <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('wl.bests')}</Text>
      <View className="gap-2.5">
        {variants.map((v) => {
          const rows = byVariant.get(v)!.sort((a, b) => a.reps - b.reps)
          return (
            <View key={v} className="rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
              <Text className="mb-2 text-sm font-bold text-dark-100">{label(v)}</Text>
              <View className="flex-row flex-wrap gap-2">
                {rows.map((b) => (
                  <View key={b.reps} className="rounded-badge bg-dark-700 px-2.5 py-1.5">
                    <Text className="text-xs font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                      {t('wl.repMax', { n: b.reps })} · {b.weight} kg
                    </Text>
                    <Text className="mt-0.5 text-[10px] text-dark-400">
                      {b.source === 'record' ? t('wl.entered') : b.date ? new Date(b.date).toLocaleDateString(intl, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )
        })}
      </View>
    </View>
  )
}

function Sessions({ sessions, planned }: { sessions: LiftHistory['sessions']; planned: string | null }) {
  const { t, intl } = useT()

  return (
    <View>
      <Text className="mb-3 text-[11px] font-bold tracking-[1.4px] text-dark-300">{t('wl.sessions')}</Text>
      {sessions.length === 0 ? (
        <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
          <Text className="text-sm text-dark-300">{t('wl.historyEmpty')}</Text>
        </View>
      ) : (
        <View className="gap-2.5">
          {sessions.map((s) => (
            <View key={s.sessionId} className="rounded-card border border-dark-600 bg-dark-800 px-4 py-3">
              <Text className="mb-2 text-sm font-bold text-dark-100">
                {new Date(s.date).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
              {s.sets.map((set) => {
                const missed = set.reps - set.madeReps
                // Only worth a word when it wasn't received as planned
                const caught = set.receive && set.receive !== planned ? t(RECEIVE_LABEL[set.receive as Receive]) : null
                const why = missed > 0 && set.missReason ? t(MISS_LABEL[set.missReason as MissReason]) : null
                const pr = set.prs.find((p) => p.previous != null) ?? set.prs[0]
                return (
                  <View key={set.setNumber} className="flex-row items-center gap-2 py-1">
                    <Text className="w-6 text-xs text-dark-400">{set.setNumber}</Text>
                    <Text className="text-sm font-semibold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
                      {set.weight} kg × {set.reps}
                    </Text>
                    <Text className={`text-xs ${missed > 0 ? 'text-brand-red' : 'text-brand-green'}`}>
                      {missed > 0 ? `${set.madeReps}/${set.reps} · ${t('wl.missed')}` : '✓'}
                    </Text>
                    {(caught || why) && (
                      <Text numberOfLines={1} className="flex-1 text-xs text-dark-400">
                        {[caught && t('wl.receivedAs', { receive: caught }), why].filter(Boolean).join(' · ')}
                      </Text>
                    )}
                    {pr && (
                      <View className="ml-auto flex-row items-center gap-1 rounded-badge bg-brand-yellow/15 px-1.5 py-0.5">
                        <TrophyIcon className="h-3 w-3 text-brand-yellow" />
                        <Text className="text-[10px] font-bold text-brand-yellow">
                          {pr.previous != null ? t('wl.repMax', { n: pr.reps }) : t('wl.firstRecord')}
                        </Text>
                      </View>
                    )}
                  </View>
                )
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}
