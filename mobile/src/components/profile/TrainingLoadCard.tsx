import { Text, View } from 'react-native'
import { MessageKey, useT } from '../../i18n'
import { FormState, LoadTrend, TrainingLoad } from '../../types'
import { Card, StatCard } from './bits'

const TREND: Record<LoadTrend, { label: MessageKey; note: MessageKey; tone: string }> = {
  ramping: { label: 'load.ramping', note: 'load.rampingNote', tone: 'text-brand-red' },
  building: { label: 'load.building', note: 'load.buildingNote', tone: 'text-brand-green' },
  maintaining: { label: 'load.maintaining', note: 'load.maintainingNote', tone: 'text-brand-teal' },
  detraining: { label: 'load.detraining', note: 'load.detrainingNote', tone: 'text-brand-yellow' },
}

const FORM: Record<FormState, MessageKey> = {
  fresh: 'load.formFresh',
  neutral: 'load.formNeutral',
  tired: 'load.formTired',
  overreaching: 'load.formOverreaching',
}

/**
 * Whether recent weeks are building fitness or overreaching (ported from the
 * web Profile). The acute:chronic ratio behind `trend` is the main
 * overuse-injury warning.
 */
export function TrainingLoadCard({ load, systemicFatigue }: { load: TrainingLoad | null; systemicFatigue: number }) {
  const { t, tn } = useT()
  if (!load) return null
  const trend = TREND[load.trend]
  const form = Math.round(load.form)

  return (
    <Card
      title={t('load.title')}
      action={load.established ? <Text className={`text-xs font-semibold ${trend.tone}`}>{t(trend.label)}</Text> : null}
    >
      {!load.established ? (
        <Text className="text-xs leading-relaxed text-dark-400">
          {load.sessionCount === 0 ? t('load.none') : tn('load.few', load.sessionCount)}
        </Text>
      ) : (
        <>
          <View className="flex-row gap-2">
            <StatCard value={String(Math.round(load.fitness))} label={t('load.fitness')} tone="text-brand-teal" />
            <StatCard value={String(Math.round(load.fatigue))} label={t('load.fatigue')} tone="text-brand-orange" />
            <StatCard value={form > 0 ? `+${form}` : String(form)} label={t(FORM[load.formState])} tone={form >= 0 ? 'text-brand-green' : 'text-brand-yellow'} />
            <StatCard
              value={`${systemicFatigue}%`}
              label={t('load.wholeBody')}
              tone={systemicFatigue >= 70 ? 'text-brand-red' : systemicFatigue >= 35 ? 'text-brand-yellow' : 'text-brand-green'}
            />
          </View>
          <Text className="mt-2 text-[11px] leading-relaxed text-dark-400">
            {t(trend.note)}
            {load.previousWeeklyLoad > 0 ? ` ${t('load.weekCompare', { week: load.weeklyLoad, previous: load.previousWeeklyLoad })}` : ''}
          </Text>
        </>
      )}
    </Card>
  )
}
