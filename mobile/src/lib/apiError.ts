/**
 * Turns an axios error into the message to show, the way the web pages did:
 * the server's own message if it sent one, `fallback` for any other server
 * answer, `offline` when the server was never reached.
 */
export const apiErrorMessage = (err: unknown, fallback: string, offline: string): string => {
  const e = err as { response?: { data?: { error?: string } } }
  if (!e?.response) return offline
  return e.response.data?.error || fallback
}

export const apiStatus = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status
