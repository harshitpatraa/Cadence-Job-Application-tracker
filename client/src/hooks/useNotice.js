import { useCallback, useEffect, useState } from 'react';

/** A short-lived message for the toast: notify('Saved') or notify('Failed', 'error'). */
export function useNotice(duration = 3500) {
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), duration);
    return () => clearTimeout(id);
  }, [notice, duration]);

  const notify = useCallback((message, tone = 'success') => setNotice({ message, tone }), []);
  return [notice, notify];
}
