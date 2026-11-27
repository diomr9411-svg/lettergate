import { useEffect, useState } from 'react';

/** True only after `on` has been true for `ms`. A loader that answers in under that time never shows. */
export function useDelayedFlag(on: boolean, ms = 250): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setElapsed(true), ms);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [on, ms]);
  return on && elapsed;
}
