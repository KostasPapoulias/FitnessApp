import AsyncStorage from '@react-native-async-storage/async-storage'
import type { SetPayload } from './workout'

/**
 * Outbox for sets logged without a connection (a basement gym). Ported from
 * frontend/src/lib/setQueue.ts, with AsyncStorage instead of IndexedDB.
 *
 * Replaying is safe because the API upserts on (workoutExerciseId, setNumber).
 * Every call is best-effort: a storage failure must never interrupt a workout.
 */

const KEY = 'somatrack_set_outbox'

/** Older entries are dropped: their session is long finished. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000
/** Give up on an entry the server keeps failing on. */
const MAX_ATTEMPTS = 8

export interface QueuedSet {
  /** `${sessionId}:${workoutExerciseId}:${setNumber}`: the upsert key */
  id: string
  sessionId: string
  payload: SetPayload
  queuedAt: number
  attempts: number
}

const read = async (): Promise<QueuedSet[]> => {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as QueuedSet[]) : []
  } catch {
    return []
  }
}

const write = async (entries: QueuedSet[]): Promise<boolean> => {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

/**
 * True when a failed request is worth retrying: no answer at all (offline,
 * timeout), or a server-side hiccup. A 4xx means the set itself is wrong and
 * would fail forever.
 */
export const isRetriableFailure = (error: unknown): boolean => {
  const status = (error as { response?: { status?: number } })?.response?.status
  if (status === undefined) return true
  return status >= 500 || status === 408 || status === 429
}

/** Add or replace a set. Re-logging the same set offline is a correction, as online. */
export const enqueueSet = async (sessionId: string, payload: SetPayload): Promise<boolean> => {
  const id = `${sessionId}:${payload.workoutExerciseId}:${payload.setNumber}`
  const entries = (await read()).filter((e) => e.id !== id)
  entries.push({ id, sessionId, payload, queuedAt: Date.now(), attempts: 0 })
  return write(entries)
}

/** Everything waiting, oldest first, without stale or hopeless entries. */
export const queuedSets = async (): Promise<QueuedSet[]> => {
  const all = await read()
  const now = Date.now()
  const fresh = all.filter((e) => now - e.queuedAt < STALE_AFTER_MS && e.attempts < MAX_ATTEMPTS)
  if (fresh.length !== all.length) await write(fresh)
  return fresh.sort((a, b) => a.queuedAt - b.queuedAt)
}

export const dequeueSet = async (id: string): Promise<void> => {
  await write((await read()).filter((e) => e.id !== id))
}

export const recordAttempt = async (id: string): Promise<void> => {
  await write((await read()).map((e) => (e.id === id ? { ...e, attempts: e.attempts + 1 } : e)))
}

/** Drop everything, e.g. on logout (the sets belong to the account signing out). */
export const clearSetQueue = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(KEY)
  } catch {
    // best-effort
  }
}
