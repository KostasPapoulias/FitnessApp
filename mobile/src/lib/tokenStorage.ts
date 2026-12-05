import * as SecureStore from 'expo-secure-store'

/**
 * The JWT, kept in the device's encrypted keychain (iOS Keychain / Android
 * Keystore) instead of the web's localStorage.
 *
 * SecureStore is async, but the axios interceptor needs the token synchronously
 * on every request — so it is read once at launch (`loadToken`) and served from
 * memory after that. Every write goes to both.
 */

const KEY = 'somatrack_token'

let cached: string | null = null

/** Call once at launch, before deciding whether the user is signed in. */
export const loadToken = async (): Promise<string | null> => {
  cached = await SecureStore.getItemAsync(KEY)
  return cached
}

export const getToken = (): string | null => cached

export const setToken = async (token: string): Promise<void> => {
  cached = token
  await SecureStore.setItemAsync(KEY, token)
}

export const clearToken = async (): Promise<void> => {
  cached = null
  await SecureStore.deleteItemAsync(KEY)
}
