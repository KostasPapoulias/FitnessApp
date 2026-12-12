import { AiProposal, Message } from '../types'
import api from './api'

/**
 * The AI coach, ported from frontend/src/services/ai.service.ts (chat parts
 * only). Which model answers is the backend's business (AI_MODEL in
 * backend/src/lib/aiProvider.ts); the app only sends text and shows replies.
 */

export interface Thread {
  id: string
  title: string | null
  createdAt: string
  /** The latest message only, for the preview line */
  messages: { messageText: string; sender: string }[]
  _count: { messages: number }
}

export const aiService = {
  /**
   * `newThread`: the server creates the thread with this first message.
   * Its own timeout: a reply runs several model rounds (search, then draft a
   * card) and took ~35 s with Nemotron Ultra, near api.ts's 45 s default. On
   * a timeout the server still saves the reply, but the phone would say "offline".
   */
  sendMessage: async (message: string, threadId?: string, newThread?: boolean) => {
    const res = await api.post('/ai/chat', { message, threadId, newThread }, { timeout: 120_000 })
    return res.data.data as { reply: string; threadId: string; proposals: AiProposal[] }
  },

  /** A thread's messages, plus its proposal cards not yet decided */
  getHistory: async (threadId: string) => {
    const res = await api.get('/ai/history', { params: { threadId } })
    return res.data.data as { messages?: Message[]; proposals?: AiProposal[] }
  },

  getThreads: async (): Promise<Thread[]> => {
    const res = await api.get('/ai/threads')
    return res.data.data
  },

  deleteThread: async (threadId: string) => {
    await api.delete(`/ai/threads/${threadId}`)
  },

  /** Apply a drafted card: the only way an AI suggestion becomes real data */
  acceptProposal: async (proposalId: string) => {
    const res = await api.post(`/ai/proposals/${proposalId}/accept`)
    // create_wod also answers with the saved WOD
    return res.data.data as { kind: AiProposal['kind']; wod?: { id: string } }
  },

  rejectProposal: async (proposalId: string) => {
    await api.post(`/ai/proposals/${proposalId}/reject`)
  },
}
