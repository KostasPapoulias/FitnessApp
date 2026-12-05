import axios from 'axios'
import { API_URL } from '../config'
import { getToken } from '../lib/tokenStorage'
import { useLocaleStore } from '../store/useLocaleStore'

/**
 * The one axios instance every service uses. Ported from frontend/src/services/api.ts.
 * Differences from the web: the token comes from SecureStore (via tokenStorage),
 * and a 401 calls a handler instead of reloading the page on /login.
 */
const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
  // Render's free plan can take ~30 s to wake up
  timeout: 45_000,
})

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  // Server messages follow the app's language, not the phone's
  config.headers['Accept-Language'] = useLocaleStore.getState().locale
  return config
})

// A 401 from these means "wrong credential" (bad password, wrong PIN), not an
// expired session — signing the user out on a mistyped PIN would be wrong.
const CREDENTIAL_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/security/pin',
  '/security/password',
]

/**
 * What to do when the session is no longer valid. Registered by useAuthStore
 * (it signs out); the root layout then shows the login screen by itself.
 * A setter instead of an import avoids an api.ts <-> useAuthStore import cycle.
 */
let onUnauthorized: () => void = () => {}
export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url: string = error.config?.url ?? ''
    const isCredentialCheck = CREDENTIAL_ENDPOINTS.some((path) => url.includes(path))
    if (error.response?.status === 401 && !isCredentialCheck) onUnauthorized()
    return Promise.reject(error)
  }
)

export default api
