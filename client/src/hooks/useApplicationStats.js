import { useCallback, useEffect, useState } from 'react';
import { getStats } from '../api/applications';

export function useApplicationStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal) => {
    try {
      setStats(await getStats(signal));
    } catch {
      // Keep showing the last known numbers if a refresh fails.
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    const onChange = () => load();
    window.addEventListener('applications:changed', onChange);
    return () => {
      controller.abort();
      window.removeEventListener('applications:changed', onChange);
    };
  }, [load]);

  return { stats, loading };
}
