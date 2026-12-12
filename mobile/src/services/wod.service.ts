import api from './api'
import type { Feel } from '../lib/weightlifting'
import type { SavedWod, WodLibrary, WodResult, WodSpec } from '../lib/wod'

export interface LogWodInput {
  wodId?: string | null
  benchmark?: string | null
  name: string
  spec: WodSpec
  mode: 'live' | 'logged'
  /** When it started (ISO) */
  dateTime: string
  /** How long it took, whatever the score */
  durationSec: number
  timeSec?: number | null
  rounds?: number | null
  reps?: number | null
  finished?: boolean
  scaled?: boolean
  feel?: Feel | null
  notes?: string | null
  /** Also keep a new WOD in "My WODs" */
  save?: boolean
  /** Where that saved WOD came from */
  source?: SavedWod['source']
}

export interface LoggedWod {
  result: WodResult
  /** The best before this one, if it was done before */
  previousBest: WodResult | null
  isBest: boolean
}

/** One WOD read off a board photo. `unmatched`: names kept as text (no catalogue match) */
export interface ScannedWod {
  name: string | null
  spec: WodSpec
  unmatched: string[]
}

/** The /api/wods endpoints (backend/src/routes/wod.routes.ts) */
export const wodService = {
  /** Your WODs and the benchmarks, each with your best; the latest results */
  getLibrary: async (): Promise<WodLibrary> => (await api.get('/wods')).data.data,

  save: async (body: { name: string; spec: WodSpec; source?: SavedWod['source'] }): Promise<SavedWod> =>
    (await api.post('/wods', body)).data.data,

  update: async (id: string, body: { name: string; spec: WodSpec }): Promise<SavedWod> =>
    (await api.put(`/wods/${id}`, body)).data.data,

  /** Its results stay in history */
  remove: async (id: string): Promise<void> => {
    await api.delete(`/wods/${id}`)
  },

  /** A done WOD: the server saves a finished session, its score and the work for fatigue */
  logResult: async (body: LogWodInput): Promise<LoggedWod> => (await api.post('/wods/results', body)).data.data,

  /**
   * A photo of the board (JPEG base64) → the WOD(s) on it, nothing saved.
   * A vision model reads it, so it gets a longer timeout than other calls.
   */
  scanBoard: async (image: string): Promise<ScannedWod[]> =>
    (await api.post('/wods/scan', { image, mime: 'image/jpeg' }, { timeout: 90_000 })).data.data.wods,

  /** Every result of one saved WOD or benchmark, newest first */
  getResults: async (by: { wodId?: string; benchmark?: string }): Promise<{ results: WodResult[]; bestId: string | null }> =>
    (await api.get('/wods/results', { params: by })).data.data,
}
