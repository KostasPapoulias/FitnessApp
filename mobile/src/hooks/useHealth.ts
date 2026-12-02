import { useCallback, useEffect, useState } from "react";
import { getHealth, Health } from "../services/health.service";
export function useHealth() {
    const [data, setData] = useState<Health | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setData(await getHealth());
        } catch (e) {
            setData(null);
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh() }, [refresh]);


    return { data, error, loading, refresh }
}