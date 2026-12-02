import { API_URL } from '../config';

export type Health = {status: string; message: string};
export async function getHealth(): Promise<Health>{
    const res = await fetch(`${API_URL}/health`, {signal: AbortSignal.timeout(5000)});
    if (!res.ok) throw new Error(`Server said ${res.status}`)
        return res.json()
};