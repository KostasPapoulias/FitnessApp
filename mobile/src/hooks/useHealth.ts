import { useCallback, useEffect, useState } from "react";
import { getHealth, Health } from "../services/health.service";

type Result = { data: Health | null; error: string | null };

/** The request, as a plain result (no state touched). */
const check = (): Promise<Result> =>
  getHealth().then(
    (data) => ({ data, error: null }),
    (e) => ({ data: null, error: e instanceof Error ? e.message : String(e) })
  );

/**
 * Backend status. Starts in `loading` and checks once on mount; `refresh`
 * re-checks on demand (the Retry button).
 *
 * State is only set inside the promise callback, never synchronously in the
 * effect — that would make React render twice in a row (lint rule
 * react-hooks/set-state-in-effect). `active` drops a late answer that arrives
 * after the screen has unmounted.
 */
export function useHealth() {
  const [result, setResult] = useState<Result>({ data: null, error: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    check().then((r) => {
      if (!active) return;
      setResult(r);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(() => {
    setLoading(true);
    check().then((r) => {
      setResult(r);
      setLoading(false);
    });
  }, []);

  return { ...result, loading, refresh };
}
