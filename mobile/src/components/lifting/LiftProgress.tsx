import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { pctOf } from '../../lib/liftLog'
import {
  comparePeriods, HistorySession, PeriodNumbers, prTimeline, sessionNumbers, weeklyNumbers,
} from '../../lib/liftStats'
import { MaxPoint, MISS_LABEL, MissReason, Receive, RECEIVE_LABEL } from '../../lib/weightlifting'
import { useThemeColors } from '../../theme/useThemeColors'
import { FeelChip, MadeDot, MissBadge, MissCross, PrBadge, Segmented, Tag } from './bits'
import { WeekChart, WeekMetric } from './charts'

/**
 * The "how am I progressing" panels of a lift, shared by the lift screen and
 * the big chart (wl-chart). Each takes the lift's sessions (oldest first) and
 * today's max for the lift; numbers come from lib/liftStats.ts, so they're
 * the same wherever they show. `mode` is the screen's kg / % switch: every
 * panel answers in what the athlete picked.
 */

type Mode = 'kg' | 'pct'

/**
 * The picked session: date and feel; top set, average intensity and lifts;
 * then one line of pills (the max it was read against, PRs, misses and why);
 * then its rows, each with a dot per set (● made, ✕ missed).
 */
export function SessionCallout({
  session, current, mode, planned = null,
}: {
  session: HistorySession
  current: number | null
  mode: Mode
  /** The lift's usual receive; a PR caught any other way is labelled ("1RM power") */
  planned?: string | null
}) {
  const { t, intl, num } = useT()
  const n = sessionNumbers(session, current)
  const pct = mode === 'pct' && n.max != null
  const variant = (receive: string | null) =>
    receive && planned && receive !== planned ? ` ${t(RECEIVE_LABEL[receive as Receive]).toLocaleLowerCase(intl)}` : ''
  const reasons = [...new Set(session.sets.filter((s) => s.madeReps < s.reps).map((m) => m.missReason).filter(Boolean))] as MissReason[]
  // Rows with each set's mark, in order
  const rows: { weight: number; reps: number; marks: boolean[]; pr: boolean }[] = []
  for (const s of session.sets) {
    const last = rows[rows.length - 1]
    const pr = (s.prs?.length ?? 0) > 0
    if (last && last.weight === s.weight && last.reps === s.reps) {
      last.marks.push(s.madeReps >= s.reps)
      last.pr ||= pr
    } else rows.push({ weight: s.weight, reps: s.reps, marks: [s.madeReps >= s.reps], pr })
  }
  const gain = (p: { weight: number; previous: number | null }) =>
    p.previous != null ? ` · +${num(p.weight - p.previous, (p.weight - p.previous) % 1 ? 1 : 0)}` : ''

  return (
    <View className="mt-4 rounded-card bg-dark-800 px-4 pb-1.5 pt-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-[15px] font-semibold text-dark-100">
          {new Date(session.date).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}
        </Text>
        {session.feel ? <FeelChip feel={session.feel} /> : null}
      </View>

      <View className="mt-3 flex-row">
        <Num label={t('detail.topSet')} value={pct ? `${n.topPct}%` : `${n.top.weight}×${n.top.reps}`} sub={pct ? `${n.top.weight}×${n.top.reps}` : n.topPct != null ? `${n.topPct}%` : undefined} />
        <Num label={t('cmp.avg')} value={n.avgPct != null ? `${n.avgPct}%` : '—'} />
        <Num label={t('cmp.reps')} value={`${n.reps}`} sub={n.max != null ? t('detail.heavyN', { n: n.heavy }) : undefined} />
      </View>

      <View className="mt-3 flex-row flex-wrap items-center gap-1.5">
        <Tag>{n.max != null ? t('detail.maxThen', { kg: n.max }) : t('detail.needMax')}</Tag>
        {n.prs.map((p) => (
          <PrBadge key={`${p.reps}-${p.receive}`} label={`${p.reps}RM${variant(p.receive)} ${p.weight}${gain(p)}`} />
        ))}
        {n.missed > 0 && (
          <MissBadge count={n.missed} label={reasons.length ? reasons.map((r) => t(MISS_LABEL[r]).toLocaleLowerCase(intl)).join(', ') : undefined} />
        )}
      </View>

      <View className="mt-2">
        {rows.map((r, i) => (
          <View key={i} className="h-[40px] flex-row items-center border-t border-dark-600">
            <Text className="w-16 text-[17px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
              {pct ? `${pctOf(r.weight, n.max)}%` : r.weight}
            </Text>
            <View className="flex-1 flex-row items-center gap-2">
              <Text className="text-[15px] text-dark-300">× {r.reps}{r.marks.length > 1 ? ` × ${r.marks.length}` : ''}</Text>
              {r.pr && <PrBadge />}
            </View>
            <Text className="w-14 text-right text-[13px] text-dark-300">{pct ? `${r.weight} kg` : n.max ? `${pctOf(r.weight, n.max)}%` : ''}</Text>
            <View className="w-20 flex-row items-center justify-end gap-1.5">
              {r.marks.map((ok, k) => (ok ? <MadeDot key={k} size={10} /> : <MissCross key={k} size={10} />))}
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

const Num = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <View className="flex-1">
    <Text className="text-[20px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text className="text-[11px] text-dark-300">{label}{sub ? ` · ${sub}` : ''}</Text>
  </View>
)

const METRICS: WeekMetric[] = ['reps', 'avgPct', 'top']

/**
 * Week by week: reps (by intensity), average intensity or the top set. Tap or drag across a week to read it in full underneath.
 */
export function WeekPanel({
  sessions, current, mode, height, onScrubChange,
}: {
  sessions: HistorySession[]
  current: number | null
  mode: Mode
  height?: number
  onScrubChange?: (active: boolean) => void
}) {
  const { t, intl, tn } = useT()
  const colors = useThemeColors()
  const [metric, setMetric] = useState<WeekMetric>('reps')
  const weeks = useMemo(() => weeklyNumbers(sessions, current), [sessions, current])
  const [picked, setPicked] = useState<number | null>(null)
  if (weeks.length === 0) return null
  const week = weeks.find((w) => w.week === picked) ?? weeks[weeks.length - 1]
  const metricLabel: Record<WeekMetric, string> = {
    reps: t('week.reps'), avgPct: t('week.avg'), top: t('week.top'),
  }

  return (
    <View className="mt-4 rounded-card bg-dark-800 p-4">
      <Text className="mb-3 text-[17px] font-semibold text-dark-100">{t('week.title')}</Text>
      <View className="mb-3">
        <Segmented options={METRICS} value={metric} onChange={setMetric} label={(m) => metricLabel[m]} size="sm" />
      </View>
      <WeekChart weeks={weeks} metric={metric} mode={mode} selected={week.week} onSelect={setPicked} height={height} onScrubChange={onScrubChange} />
      {metric === 'reps' && (
        <View className="mt-3 flex-row flex-wrap gap-3">
          {['<70%', '70–79', '80–89', '90%+'].map((label, i) => (
            <View key={label} className="flex-row items-center gap-1.5">
              <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors.intensity[i] }} />
              <Text className="text-xs text-dark-300">{label}</Text>
            </View>
          ))}
        </View>
      )}
      {/* The picked week in full */}
      <View className="mt-3 rounded-[10px] bg-dark-700 px-3 py-2">
        <Text className="text-[13px] font-semibold text-dark-100">
          {t('week.of', { date: new Date(week.week).toLocaleDateString(intl, { day: 'numeric', month: 'short' }) })}
          <Text className="font-normal text-dark-300">  ·  {tn('week.sessions', week.sessions)}</Text>
        </Text>
        <Text className="mt-0.5 text-[13px] text-dark-300">
          {t('chart.liftsN', { n: week.reps })}{week.heavyReps ? ` · ${t('detail.heavyN', { n: week.heavyReps })}` : ''}
          {week.avgPct != null ? ` · ${t('chart.avgPct', { n: week.avgPct })}` : ''}
          {week.topKg != null ? ` · ${t('detail.top')} ${mode === 'pct' && week.topPct != null ? `${week.topPct}%` : `${week.topKg} kg`}` : ''}
          {week.heavy.tried > 0 ? ` · ${t('week.make', { made: week.heavy.made, tried: week.heavy.tried })}` : ''}
        </Text>
      </View>
    </View>
  )
}

/** The last 4 weeks against the 4 before, with what moved */
export function PeriodCompare({ sessions, current, now }: { sessions: HistorySession[]; current: number | null; now: Date }) {
  const { t } = useT()
  const { recent, before } = useMemo(() => comparePeriods(sessions, current, now), [sessions, current, now])
  if (recent.sessions === 0 && before.sessions === 0) return null
  const rows: { label: string; key: keyof PeriodNumbers; fmt: (v: number) => string; higherIsBetter: boolean | null }[] = [
    { label: t('cmp.top'), key: 'topKg', fmt: (v) => `${v} kg`, higherIsBetter: true },
    { label: t('cmp.avg'), key: 'avgPct', fmt: (v) => `${v}%`, higherIsBetter: null },
    { label: t('cmp.make'), key: 'makeRate', fmt: (v) => `${v}%`, higherIsBetter: true },
    { label: t('cmp.reps'), key: 'reps', fmt: (v) => `${v}`, higherIsBetter: null },
    { label: t('cmp.heavy'), key: 'heavyReps', fmt: (v) => `${v}`, higherIsBetter: null },
    { label: t('cmp.sessions'), key: 'sessions', fmt: (v) => `${v}`, higherIsBetter: null },
  ]
  return (
    <View className="mt-4 rounded-card bg-dark-800 px-4 pb-2 pt-3.5">
      <Text className="text-[17px] font-semibold text-dark-100">{t('cmp.title')}</Text>
      <Text className="mb-1 text-xs text-dark-300">{t('cmp.hint')}</Text>
      <View className="flex-row border-b border-dark-600 pb-1.5 pt-1">
        <Text className="flex-1 text-[11px] uppercase text-dark-300" />
        <Text className="w-20 text-right text-[11px] uppercase text-dark-300">{t('cmp.before')}</Text>
        <Text className="w-20 text-right text-[11px] uppercase text-dark-300">{t('cmp.recent')}</Text>
        <Text className="w-14 text-right text-[11px] uppercase text-dark-300">Δ</Text>
      </View>
      {rows.map((r, i) => {
        const a = before[r.key]
        const b = recent[r.key]
        const delta = a != null && b != null ? b - a : null
        return (
          <View key={r.key} className={`h-[38px] flex-row items-center ${i < rows.length - 1 ? 'border-b border-dark-600' : ''}`}>
            <Text className="flex-1 text-[14px] text-dark-100">{r.label}</Text>
            <Text className="w-20 text-right text-[14px] text-dark-300">{a != null ? r.fmt(a) : '—'}</Text>
            <Text className="w-20 text-right text-[14px] font-semibold text-dark-100">{b != null ? r.fmt(b) : '—'}</Text>
            <Delta value={delta} good={r.higherIsBetter} />
          </View>
        )
      })}
    </View>
  )
}

/** ↑ 4 in teal when up is good, ↓ in red when down is bad, grey when it's neither */
function Delta({ value, good }: { value: number | null; good: boolean | null }) {
  const colors = useThemeColors()
  if (value == null || value === 0) return <Text className="w-14 text-right text-[13px] text-dark-300">{value === 0 ? '=' : ''}</Text>
  const up = value > 0
  const color = good == null ? colors.neutral[300] : up === good ? colors.teal : colors.miss
  const text = `${Math.abs(Math.round(value * 10) / 10)}`
  return (
    <Text className="w-14 text-right text-[13px] font-semibold" style={{ color }}>
      {up ? '↑' : '↓'} {text}
    </Text>
  )
}

/** How the max this lift's % reads from got where it is: each step, dated */
export function MaxTimeline({ points, title }: { points: MaxPoint[]; title: string }) {
  const { t, intl, num } = useT()
  const colors = useThemeColors()
  if (points.length === 0) return null
  const first = points[0]
  const last = points[points.length - 1]
  const gain = Math.round((last.weight - first.weight) * 10) / 10
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'short', year: '2-digit' }) : '—')
  const weeks = first.date && last.date ? Math.max(1, Math.round((Date.parse(last.date) - Date.parse(first.date)) / (7 * 86400000))) : null
  return (
    <View className="mt-4 rounded-card bg-dark-800 px-4 pb-1 pt-3.5">
      <Text className="text-[17px] font-semibold text-dark-100">{title}</Text>
      <Text className="mb-1 text-[13px] text-dark-300">
        {gain > 0 && weeks ? t('maxes.gain', { kg: num(gain, gain % 1 ? 1 : 0), weeks }) : t('maxes.steady', { date: fmt(last.date) })}
      </Text>
      {[...points].reverse().slice(0, 8).map((p, i, list) => {
        const prev = list[i + 1]
        const d = prev ? Math.round((p.weight - prev.weight) * 10) / 10 : null
        return (
          <View key={p.id ?? `${p.date}-${i}`} className="h-[40px] flex-row items-center border-t border-dark-600">
            <Text className="w-24 text-[14px] text-dark-300">{fmt(p.date)}</Text>
            <Text className="flex-1 text-[17px] font-bold text-dark-100">{p.weight} <Text className="text-[12px] font-normal text-dark-300">kg</Text></Text>
            {d != null && d !== 0 && (
              <Text className="mr-3 text-[13px] font-semibold" style={{ color: d > 0 ? colors.teal : colors.miss }}>
                {d > 0 ? '+' : ''}{num(d, d % 1 ? 1 : 0)}
              </Text>
            )}
            <Text className="w-20 text-right text-[12px] text-dark-300">{t(p.source === 'estimate' ? 'max.src.estimate' : p.source === 'tested' ? 'max.src.tested' : 'max.src.logged')}</Text>
          </View>
        )
      })}
    </View>
  )
}

/** The bests this lift set, newest first; tap one to see its session */
export function PrList({
  sessions, current, mode, onPick, planned = null,
}: {
  sessions: HistorySession[]
  current: number | null
  mode: Mode
  onPick: (sessionId: string) => void
  /** The lift's usual receive; a PR caught any other way is labelled */
  planned?: string | null
}) {
  const { t, intl, num } = useT()
  const colors = useThemeColors()
  const prs = useMemo(() => prTimeline(sessions, current), [sessions, current])
  const [all, setAll] = useState(false)
  if (prs.length === 0) return null
  const shown = all ? prs : prs.slice(0, 6)
  return (
    <View className="mt-4 rounded-card bg-dark-800 px-4 pb-1 pt-3.5">
      <Text className="mb-1 text-[17px] font-semibold text-dark-100">
        {t('pr.title')} <Text className="text-[13px] font-normal text-dark-300">· {prs.length}</Text>
      </Text>
      {shown.map((p) => (
        <Pressable key={`${p.sessionId}-${p.reps}-${p.receive}`} onPress={() => onPick(p.sessionId)} className="h-[48px] flex-row items-center border-t border-dark-600 active:opacity-60">
          <Text className="w-20 text-[17px] font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
            {mode === 'pct' && p.pct != null ? `${p.pct}%` : p.weight}
            <Text className="text-[12px] font-normal text-dark-300">{mode === 'pct' && p.pct != null ? '' : ' kg'}</Text>
          </Text>
          <View className="flex-1 flex-row items-center gap-1.5">
            <PrBadge label={`${p.reps}RM`} />
            {p.receive && planned && p.receive !== planned ? (
              <Text className="text-[12px] text-dark-300">{t(RECEIVE_LABEL[p.receive as Receive]).toLocaleLowerCase(intl)}</Text>
            ) : null}
          </View>
          <View className="items-end">
            <Text className="text-[13px] font-semibold" style={{ color: p.previous != null ? colors.teal : colors.neutral[300] }}>
              {p.previous != null ? `+${num(p.weight - p.previous, (p.weight - p.previous) % 1 ? 1 : 0)}` : t('pr.first')}
            </Text>
            <Text className="text-[11px] text-dark-300">{new Date(p.date).toLocaleDateString(intl, { day: 'numeric', month: 'short' })}</Text>
          </View>
        </Pressable>
      ))}
      {prs.length > 6 && (
        <Pressable onPress={() => setAll(!all)} className="border-t border-dark-600 py-2.5 active:opacity-60">
          <Text className="text-center text-[13px] font-semibold text-brand-teal">{all ? t('pr.less') : t('pr.all', { n: prs.length })}</Text>
        </Pressable>
      )}
    </View>
  )
}
