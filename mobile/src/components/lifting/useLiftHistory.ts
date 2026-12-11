import { useCallback, useEffect, useState } from 'react'
import { ownMax } from '../../lib/liftLog'
import { pctRef } from '../../lib/weightlifting'
import { useWeightliftingStore } from '../../store/useWeightliftingStore'

/**
 * Everything a lift's screens need, in one place: its history (from the
 * store's cache, fetched if missing), and which max its % reads from.
 *
 * The lift screen and the big chart both call this with the same id, so they
 * share one fetch and always agree on the max. `reload` refetches (pull to
 * refresh); `error` is set when the fetch failed and nothing is cached.
 */
export function useLiftHistory(exerciseId: string) {
  const summary = useWeightliftingStore((s) => s.summary)
  const exercise = useWeightliftingStore((s) => s.lifts.find((l) => l.id === exerciseId))
  const data = useWeightliftingStore((s) => s.histories[exerciseId] ?? null)
  const [error, setError] = useState(false)

  const reload = useCallback(
    () =>
      useWeightliftingStore
        .getState()
        .loadHistory(exerciseId)
        .then(() => setError(false))
        .catch(() => setError(true)),
    [exerciseId],
  )
  // Always refresh on open; the cached copy shows meanwhile
  useEffect(() => {
    void reload()
  }, [reload])

  // Which max this lift's % reads from (same family only), and what it is
  const ref = exercise ? pctRef(exercise) : null
  const max = ref?.kind === 'base' ? summary?.maxes[ref.base] ?? null : ownMax(summary?.bests ?? [], exerciseId)
  const maxHistory = ref?.kind === 'base' ? summary?.maxHistory?.[ref.base] ?? [] : []

  return { summary, exercise, data, error, reload, ref, max, currentMax: max?.weight ?? null, maxHistory }
}
