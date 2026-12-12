import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { apiErrorMessage } from '../../lib/apiError'
import { aiService } from '../../services/ai.service'
import { useWodStore } from '../../store/useWodStore'
import { AiProposal } from '../../types'
import { FlameIcon } from '../icons'
import { FormatTag, movementLine, specLine } from '../wod/bits'

/**
 * A WOD the coach wrote. Unlike the other cards, nothing has to be saved to
 * use it: the card holds the whole WOD, so
 *   Start live   copies it into the WOD draft and opens the clock
 *   Log result   copies it and opens the score form (done without the app)
 *   Edit         copies it and opens the builder (change weights, then go)
 *   Save         keeps it in My WODs (the one server step; once only)
 * Those three work even after the card has expired: they only copy what the
 * card shows. Saving is the only part that expires, like every other card.
 *
 * Each opens a screen in the Workout tab: expo-router switches tab and puts
 * the screen on that tab's stack, on top of the Start screen
 * (unstable_settings in workout/_layout.tsx).
 */
export function WodProposalCard({ proposal, onResolved }: { proposal: AiProposal; onResolved: (id: string) => void }) {
  const { t } = useT()
  const wod = proposal.wod!
  const [savedId, setSavedId] = useState<string | null>(wod.wodId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const expired = proposal.status === 'expired'
  const saved = savedId != null

  /** Copy the WOD into the draft (results link to the saved WOD or the benchmark), then go */
  const open = (to: 'live' | 'log' | 'edit') => {
    const go = () => {
      const store = useWodStore.getState()
      store.open({ name: wod.name, spec: wod.spec, benchmark: wod.benchmark, wodId: savedId, source: 'coach' })
      if (to === 'live') {
        store.start()
        router.push('/workout/wod-live')
      } else {
        router.push(to === 'log' ? '/workout/wod-result' : '/workout/wod-build')
      }
    }
    // Opening this one would drop a run that's still going
    const live = useWodStore.getState().live
    if (live && !live.endedAt) {
      Alert.alert(t('wodCard.runningTitle'), t('wodCard.runningBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('wodCard.replace'), style: 'destructive', onPress: go },
      ])
    } else go()
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await aiService.acceptProposal(proposal.id)
      setSavedId(res.wod?.id ?? '')
      void useWodStore.getState().loadLibrary()
    } catch (err) {
      setError(apiErrorMessage(err, t('proposal.failed'), t('common.offline')))
    } finally {
      setBusy(false)
    }
  }

  const dismiss = async () => {
    setBusy(true)
    await aiService.rejectProposal(proposal.id).catch(() => {})
    onResolved(proposal.id)
  }

  return (
    <View className="ml-10 overflow-hidden rounded-2xl border border-brand-teal/40 bg-brand-teal/10">
      <View className="flex-row items-start gap-2 px-4 pb-1 pt-3">
        <FlameIcon className="mt-0.5 h-4 w-4 text-brand-teal" />
        <View className="min-w-0 flex-1">
          <Text className="text-[10px] font-bold tracking-wider text-brand-teal">
            {saved ? t('wodCard.saved') : t('wodCard.label')}
          </Text>
          <View className="mt-0.5 flex-row items-center gap-2">
            <Text className="shrink text-sm font-bold text-dark-100">{wod.name}</Text>
            <FormatTag format={wod.spec.format} />
          </View>
          <Text className="mt-0.5 text-xs text-dark-300">{specLine(wod.spec, t)}</Text>
        </View>
      </View>

      <View className="gap-1 px-4 pb-2 pt-1.5">
        {wod.spec.movements.map((m, i) => (
          <Text key={i} className="text-[13px] leading-snug text-dark-100">
            • {movementLine(m, wod.spec, t)}
            {!m.exerciseId && <Text className="text-[11px] text-dark-400">  {t('wod.textOnly')}</Text>}
          </Text>
        ))}
        {wod.notes && <Text className="mt-1 text-xs italic leading-snug text-dark-300">{wod.notes}</Text>}
      </View>

      {error && <Text className="px-4 pb-2 text-xs font-semibold text-brand-red">{error}</Text>}

      <View className="gap-2 px-3 pb-3 pt-1">
        <View className="flex-row gap-2">
          <Pressable onPress={() => open('live')} accessibilityRole="button" className="flex-1 items-center rounded-btn bg-brand-teal py-2.5 active:opacity-80">
            <Text className="text-[13px] font-extrabold text-dark-900">{t('wod.startLive')}</Text>
          </Pressable>
          <Pressable onPress={() => open('log')} accessibilityRole="button" className="flex-1 items-center rounded-btn border border-dark-600 bg-dark-800 py-2.5 active:opacity-70">
            <Text className="text-[13px] font-bold text-dark-100">{t('wod.logResult')}</Text>
          </Pressable>
        </View>
        <View className="flex-row items-center justify-between px-1">
          <SmallAction label={t('wodCard.edit')} onPress={() => open('edit')} />
          {saved ? (
            <Text className="text-xs font-semibold text-dark-300">✓ {t('wodCard.inMyWods')}</Text>
          ) : expired ? (
            <Text className="text-xs text-dark-400">{t('wodCard.expired')}</Text>
          ) : (
            <SmallAction label={busy ? t('proposal.adding') : t('wodCard.save')} onPress={save} disabled={busy} />
          )}
          {!saved && !expired && <SmallAction label={t('proposal.noThanks')} onPress={dismiss} disabled={busy} muted />}
        </View>
      </View>
    </View>
  )
}

function SmallAction({ label, onPress, disabled, muted }: { label: string; onPress: () => void; disabled?: boolean; muted?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button" className="py-1 active:opacity-60 disabled:opacity-40">
      <Text className={`text-xs font-bold ${muted ? 'text-dark-400' : 'text-brand-teal'}`}>{label}</Text>
    </Pressable>
  )
}
