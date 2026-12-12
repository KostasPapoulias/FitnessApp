import { router, useFocusEffect } from 'expo-router'
import { type ReactNode, useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, Text, View } from 'react-native'
import { FeelChip } from '../../../components/lifting/bits'
import { ChevronRightIcon, PlusIcon, SparkleIcon, TrophyIcon } from '../../../components/icons'
import { Screen } from '../../../components/Screen'
import { FormatTag, scoreText, SectionTitle, specLine } from '../../../components/wod/bits'
import { useT } from '../../../i18n'
import { localDay } from '../../../lib/liftLog'
import { BenchmarkWod, SavedWod, WodResult } from '../../../lib/wod'
import { wodService } from '../../../services/wod.service'
import { blankDraft, useWodStore } from '../../../store/useWodStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The WOD home: start a new one, do one of yours or a benchmark again, and
 * the latest results. Opening any of them copies it into the builder
 * (useWodStore.draft), where it can be changed, started live, or logged.
 *
 * A run that's still going (or ended but not saved) shows on top, so
 * leaving the screen never loses it.
 */
export default function WodHome() {
  const { t } = useT()
  const { teal } = useThemeColors()
  const library = useWodStore((s) => s.library)
  const error = useWodStore((s) => s.libraryError)
  const live = useWodStore((s) => s.live)
  const draft = useWodStore((s) => s.draft)
  const [refreshing, setRefreshing] = useState(false)

  useFocusEffect(
    useCallback(() => {
      void useWodStore.getState().loadLibrary()
    }, []),
  )

  const refresh = async () => {
    setRefreshing(true)
    await useWodStore.getState().loadLibrary()
    setRefreshing(false)
  }

  const openNew = () => {
    useWodStore.getState().open(blankDraft())
    router.push('/workout/wod-build')
  }
  const openSaved = (w: SavedWod) => {
    useWodStore.getState().open({ name: w.name, spec: w.spec, wodId: w.id })
    router.push('/workout/wod-build')
  }
  const openBenchmark = (b: BenchmarkWod) => {
    useWodStore.getState().open({ name: b.name, spec: b.spec, benchmark: b.key })
    router.push('/workout/wod-build')
  }
  const remove = (w: SavedWod) =>
    Alert.alert(t('wod.deleteTitle', { name: w.name }), t('wod.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('wod.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await wodService.remove(w.id)
            await useWodStore.getState().loadLibrary()
          } catch {
            Alert.alert(t('common.offline'))
          }
        },
      },
    ])

  return (
    <Screen scroll refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={teal} />}>
      {/* A run on the go, or done and waiting for its score */}
      {live && draft && (
        <Pressable
          onPress={() => router.push(live.endedAt ? '/workout/wod-result' : '/workout/wod-live')}
          className="mb-4 flex-row items-center gap-3 rounded-card border border-brand-teal bg-brand-teal/10 px-4 py-3.5 active:opacity-80"
        >
          <View className="flex-1">
            <Text className="text-[15px] font-bold text-dark-100">{draft.name || t('wod.untitled')}</Text>
            <Text className="text-xs text-dark-300">{live.endedAt ? t('wod.unsaved') : t('wod.running')}</Text>
          </View>
          <Text className="text-sm font-bold text-brand-teal">{live.endedAt ? t('wod.addScore') : t('wod.resume')}</Text>
        </Pressable>
      )}

      <Pressable onPress={openNew} className="flex-row items-center gap-3 rounded-card bg-brand-teal px-4 py-4 active:opacity-80">
        <PlusIcon className="h-5 w-5 text-black" />
        <View className="flex-1">
          <Text className="text-base font-bold text-black">{t('wod.new')}</Text>
          <Text className="text-xs text-black/70">{t('wod.newSub')}</Text>
        </View>
      </Pressable>
      {/* The coach writes one (its card opens it here); a photo of the board is next */}
      <View className="mt-2.5 flex-row gap-2.5">
        <Pressable
          onPress={() => router.push({ pathname: '/ai/[threadId]', params: { threadId: 'new', ask: t('wod.coachAsk') } })}
          className="flex-1 flex-row items-center gap-2 rounded-card border border-dark-600 bg-dark-800 px-3 py-2.5 active:opacity-70"
        >
          <SparkleIcon className="h-4 w-4 text-brand-teal" />
          <Text className="flex-1 text-xs font-semibold text-dark-100" numberOfLines={1}>{t('wod.fromCoach')}</Text>
        </Pressable>
        <Soon label={t('wod.fromPhoto')} />
      </View>

      {!library && !error && <ActivityIndicator className="mt-10" color={teal} />}
      {error && !library && <Text className="mt-8 text-center text-sm text-dark-300">{t('common.offline')}</Text>}

      {library && library.mine.length > 0 && (
        <>
          <SectionTitle>{t('wod.mine')}</SectionTitle>
          <View className="gap-2">
            {library.mine.map((w) => (
              <WodRow key={w.id} name={w.name} spec={w.spec} best={w.best} timesDone={w.timesDone} onPress={() => openSaved(w)} onLongPress={() => remove(w)} />
            ))}
          </View>
          <Text className="mt-1.5 text-[11px] text-dark-400">{t('wod.longPressDelete')}</Text>
        </>
      )}

      {library && library.recent.length > 0 && (
        <>
          <SectionTitle>{t('wod.recent')}</SectionTitle>
          <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
            {library.recent.slice(0, 5).map((r, i) => (
              <RecentRow key={r.id} result={r} first={i === 0} />
            ))}
          </View>
        </>
      )}

      {library && (
        <>
          <SectionTitle>{t('wod.benchmarks')}</SectionTitle>
          <Text className="-mt-1 mb-2 text-xs leading-relaxed text-dark-400">{t('wod.benchmarksSub')}</Text>
          <View className="gap-2">
            {library.benchmarks.map((b) => (
              <WodRow
                key={b.key}
                name={b.name}
                spec={b.spec}
                best={b.best}
                timesDone={b.timesDone}
                tag={b.kind === 'hero' ? t('wod.hero') : undefined}
                onPress={() => openBenchmark(b)}
              />
            ))}
          </View>
        </>
      )}
    </Screen>
  )
}

function WodRow({
  name, spec, best, timesDone, tag, onPress, onLongPress,
}: Pick<SavedWod, 'name' | 'spec' | 'best' | 'timesDone'> & { tag?: string; onPress: () => void; onLongPress?: () => void }) {
  const { t, tn } = useT()
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      className="flex-row items-center gap-3 rounded-card border border-dark-600 bg-dark-800 px-4 py-3 active:opacity-80"
    >
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-[15px] font-bold text-dark-100">{name}</Text>
          {tag && <Text className="text-[10px] font-bold uppercase text-dark-400">{tag}</Text>}
        </View>
        <Text className="mt-0.5 text-xs text-dark-300" numberOfLines={1}>
          {specLine(spec, t)} · {spec.movements.map((m) => m.name).join(', ')}
        </Text>
      </View>
      {best && (
        <View className="items-end">
          <View className="flex-row items-center gap-1">
            <TrophyIcon className="h-3 w-3 text-brand-teal" />
            <Text className="text-sm font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{scoreText(best, t)}</Text>
          </View>
          <Text className="text-[11px] text-dark-400">{tn('wod.timesDone', timesDone)}</Text>
        </View>
      )}
      <ChevronRightIcon className="h-4 w-4 text-dark-400" />
    </Pressable>
  )
}

function RecentRow({ result: r, first }: { result: WodResult; first: boolean }) {
  const { t, intl } = useT()
  const date = new Date(r.dateTime).toLocaleDateString(intl, { day: 'numeric', month: 'short' })
  return (
    <Pressable
      onPress={() => router.navigate({ pathname: '/calendar', params: { date: localDay(new Date(r.dateTime)) } })}
      className={`flex-row items-center gap-3 px-4 py-3 active:opacity-70 ${first ? '' : 'border-t border-dark-600'}`}
    >
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-sm font-semibold text-dark-100">{r.name}</Text>
          <FormatTag format={r.format} />
        </View>
        <Text className="mt-0.5 text-xs text-dark-400">
          {date}{r.scaled ? ` · ${t('wod.scaled')}` : ` · ${t('wod.rx')}`}
        </Text>
      </View>
      {r.feel && <FeelChip feel={r.feel} />}
      <Text className="min-w-[56px] text-right text-[15px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
        {scoreText(r, t)}
      </Text>
    </Pressable>
  )
}

function Soon({ label, icon }: { label: string; icon?: ReactNode }) {
  const { t } = useT()
  return (
    <View className="flex-1 flex-row items-center gap-2 rounded-card border border-dark-600 bg-dark-800 px-3 py-2.5 opacity-60">
      {icon}
      <Text className="flex-1 text-xs font-semibold text-dark-200" numberOfLines={1}>{label}</Text>
      <Text className="rounded-badge bg-dark-700 px-1.5 py-0.5 text-[9px] font-bold text-dark-300">{t('start.soon')}</Text>
    </View>
  )
}
