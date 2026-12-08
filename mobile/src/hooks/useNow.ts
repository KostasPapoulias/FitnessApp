import { useEffect, useState } from 'react'

/**
 * The current time (epoch ms), refreshed every `intervalMs`. For clocks and
 * countdowns.
 *
 * Countdowns in this app never count ticks ("one less each second"): they
 * compare a saved deadline with this value. A timer that counts ticks drifts,
 * and stops entirely while iOS has the app paused in the background. A deadline
 * is still right when the app comes back.
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
