import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { apiErrorMessage } from '../../lib/apiError'
import { aiService } from '../../services/ai.service'
import { AiProposal } from '../../types'
import { CalendarIcon, DumbbellIcon, PencilIcon } from '../icons'
import { WodProposalCard } from './WodProposalCard'

const fmtWhen = (iso: string, intl: string) =>
  new Date(iso).toLocaleString(intl, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/**
 * A plan, schedule or exercise the coach drafted, waiting for your tap
 * (ported from the web's ProposalCard). Nothing is saved until Add, so the
 * card lists exactly what will be.
 *
 * Changed from the web: once added there's no "Open in planner" / "View
 * exercise" button, because Plans and the exercise page aren't on mobile
 * yet. The card says it was added and stays readable.
 */
export function ProposalCard(props: { proposal: AiProposal; onResolved: (id: string) => void }) {
  // A WOD card works differently (start, log, edit, save): its own component
  return props.proposal.kind === 'create_wod' && props.proposal.wod
    ? <WodProposalCard {...props} />
    : <PlanProposalCard {...props} />
}

function PlanProposalCard({ proposal, onResolved }: { proposal: AiProposal; onResolved: (id: string) => void }) {
  const { t, intl } = useT()
  const isExercise = proposal.kind === 'create_exercise'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accepted, setAccepted] = useState(false)

  const expired = proposal.status === 'expired'
  const added = accepted || proposal.status === 'applied'

  const accept = async () => {
    setBusy(true)
    setError(null)
    try {
      await aiService.acceptProposal(proposal.id)
      setAccepted(true)
    } catch (err) {
      // 409: expired or already used; the server says which
      setError(apiErrorMessage(err, t('proposal.failed'), t('common.offline')))
    } finally {
      setBusy(false)
    }
  }

  const dismiss = async () => {
    setBusy(true)
    // A failed dismiss is harmless: the draft expires anyway
    await aiService.rejectProposal(proposal.id).catch(() => {})
    onResolved(proposal.id)
  }

  const label = expired
    ? t('proposal.expired')
    : isExercise ? t(added ? 'proposal.addedExercise' : 'proposal.newExercise') : t(added ? 'proposal.addedPlan' : 'proposal.newPlan')

  return (
    <View className="ml-10 overflow-hidden rounded-2xl border border-brand-teal/40 bg-brand-teal/10">
      <View className="flex-row items-start gap-2 px-4 pb-2 pt-3">
        <View className="mt-0.5">
          {isExercise ? <PencilIcon className="h-4 w-4 text-brand-teal" /> : <DumbbellIcon className="h-4 w-4 text-brand-teal" />}
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-[10px] font-bold tracking-wider text-brand-teal">{label}</Text>
          <Text className="mt-0.5 text-sm font-bold text-dark-100">{proposal.title}</Text>
        </View>
      </View>

      {proposal.lines.length > 0 && (
        <View className="gap-1 px-4 pb-2">
          {proposal.lines.map((line, i) => (
            <Text key={i} className="text-[13px] leading-snug text-dark-200">• {line}</Text>
          ))}
        </View>
      )}

      {proposal.scheduledFor && (
        <View className="flex-row items-center gap-1.5 px-4 pb-2">
          <CalendarIcon className="h-3.5 w-3.5 text-dark-300" />
          <Text className="flex-1 text-xs text-dark-300">
            {fmtWhen(proposal.scheduledFor, intl)}
            {proposal.reminderAt ? ` · ${t('proposal.reminder', { when: fmtWhen(proposal.reminderAt, intl) })}` : ''}
          </Text>
        </View>
      )}

      {error && <Text className="px-4 pb-2 text-xs font-semibold text-brand-red">{error}</Text>}
      {expired && <Text className="px-4 pb-3 text-xs text-dark-400">{t('proposal.expiredNote')}</Text>}

      {!expired && !added && (
        <View className="flex-row gap-2 px-3 pb-3 pt-1">
          <Pressable onPress={accept} disabled={busy} accessibilityRole="button"
            className="flex-1 items-center rounded-btn bg-brand-teal py-2.5 active:opacity-80 disabled:opacity-40">
            <Text className="text-[13px] font-extrabold text-dark-900">
              {busy ? t('proposal.adding')
                : isExercise ? t('proposal.addExercise')
                  : proposal.scheduledFor ? t('proposal.addSchedule') : t('proposal.addPlan')}
            </Text>
          </Pressable>
          <Pressable onPress={dismiss} disabled={busy} accessibilityRole="button"
            className="items-center rounded-btn border border-dark-600 bg-dark-800 px-4 py-2.5 active:opacity-70 disabled:opacity-40">
            <Text className="text-[13px] font-bold text-dark-100">{t('proposal.noThanks')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}
