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
  /** `newThread`: the server creates the thread with this first message */
  sendMessage: async (message: string, threadId?: string, newThread?: boolean) => {
    const res = await api.post('/ai/chat', { message, threadId, newThread })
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
    return res.data.data as { kind: AiProposal['kind'] }
  },

  rejectProposal: async (proposalId: string) => {
    await api.post(`/ai/proposals/${proposalId}/reject`)
  },
}
