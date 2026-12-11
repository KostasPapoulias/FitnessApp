import api from './api'

/**
 * Ported from frontend/src/services/security.service.ts: the password and
 * session calls. (The PIN lock isn't ported; see profile/security.tsx.)
 */
export const securityService = {
  /** Revokes every token on the account, this device's included */
  signOutEverywhere: async (): Promise<void> => {
    await api.post('/security/sign-out-everywhere')
  },

  /** Also revokes every session: sign in again afterwards. A wrong current password is a 401 (not a sign-out: see api.ts) */
  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await api.put('/security/password', { currentPassword, newPassword })
  },
}
