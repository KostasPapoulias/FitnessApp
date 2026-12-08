import { useCallback, useEffect, useState } from 'react'
import { progressService } from '../services/progress.service'
import { HistoryRow } from '../types'

/**
 * One filter's history list: first page on mount, more pages on demand,
 * pull-to-refresh. The web kept all of this inside the page; here it's a hook
 * so the screen is only layout.
 *
 * The filter is fixed for the hook's lifetime. To switch filters the screen
 * remounts the list with a new `key` — React then starts this hook from its
 * initial state (loading, empty), so there's no "reset everything" code, and
 * no setState called synchronously inside an effect.
 */
export function useHistory(modality?: string) {
  const [sessions, setSessions] = useState<HistoryRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<'load' | 'loadMore' | null>(null)

  const firstPage = useCallback(() => progressService.getHistory({ modality }), [modality])

  // First page. State is only set in the callbacks; `active` drops a late
  // answer after the list has unmounted (e.g. the filter changed).
  useEffect(() => {
    let active = true
    firstPage().then(
      (page) => {
        if (!active) return
        setSessions(page.sessions)
        setCursor(page.nextCursor)
        setIsLoading(false)
      },
      () => {
        if (!active) return
        setError('load')
        setIsLoading(false)
      }
    )
    return () => {
      active = false
    }
  }, [firstPage])

  /** Next page; FlatList calls it when the user nears the bottom. */
  const loadMore = useCallback(() => {
    if (!cursor || isLoadingMore || isLoading) return
    setIsLoadingMore(true)
    progressService
      .getHistory({ cursor, modality })
      .then((page) => {
        setSessions((prev) => [...prev, ...page.sessions])
        setCursor(page.nextCursor)
        setError(null)
      })
      .catch(() => setError('loadMore'))
      .finally(() => setIsLoadingMore(false))
  }, [cursor, isLoadingMore, isLoading, modality])

  /** Pull-to-refresh: replace the list with a fresh first page. */
  const refresh = useCallback(() => {
    setIsRefreshing(true)
    firstPage()
      .then((page) => {
        setSessions(page.sessions)
        setCursor(page.nextCursor)
        setError(null)
      })
      .catch(() => setError('load'))
      .finally(() => setIsRefreshing(false))
  }, [firstPage])

  return {
    sessions,
    // null cursor = the server said this was the last page
    hasMore: cursor != null,
    isLoading,
    isLoadingMore,
    isRefreshing,
    error,
    loadMore,
    refresh,
  }
}
