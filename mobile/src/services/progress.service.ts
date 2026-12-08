import api from './api'
import { HistoryPage } from '../types'

/** Ported from frontend/src/services/progress.service.ts; add the other calls as screens need them. */
export const progressService = {
  /** One page of session history. Pass the previous page's `nextCursor` to continue. */
  getHistory: async (
    options: { cursor?: string; limit?: number; modality?: string } = {}
  ): Promise<HistoryPage> => {
    const res = await api.get('/progress/history', { params: options })
    return res.data.data
  },
}
