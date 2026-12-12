import api from './api'

/** Password-reset calls. Sign-in and registration live in useAuthStore, which owns the token. */
export const authService = {
  /** Email a 6-digit reset code. The server answers the same whether or not the address is registered. */
  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const res = await api.post('/auth/forgot-password', { email })
    return res.data.data
  },

  /** Check the emailed code and set a new password. Returns no session: the user signs in after. */
  resetPassword: async (email: string, code: string, password: string): Promise<{ message: string }> => {
    const res = await api.post('/auth/reset-password', { email, code, password })
    return res.data.data
  },
}
