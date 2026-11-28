import { useEffect, useState } from 'react';
import { useDelayedFlag } from '../ui/useDelayedFlag';

/** A read that is still running after this long gets a plain explanation. Fast reads never show it. */
const SHOW_AFTER_MS = 8_000;

function Elapsed({ startedAt }: { startedAt: number }) {
  const [seconds, setSeconds] = useState(() => Math.floor((performance.now() - startedAt) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  // The seconds are hidden from screen readers on purpose: a status that changes every second would be read out every second.
  return (
    <span aria-hidden="true">
      {' '}
      {seconds} s
    </span>
  );
}

/**
 * Shown under the loading placeholder while the AI on this device reads. On an older laptop a read takes from
 * half a minute to nearly two (measured 27 to 107 s), and grey bars alone look like a frozen page.
 */
export function ReadingNote() {
  const [startedAt] = useState(() => performance.now());
  const slow = useDelayedFlag(true, SHOW_AFTER_MS);
  if (!slow) return null;
  return (
    <p className="note">
      <output>Still reading on your device. A read can take one to two minutes on an older laptop. Nothing leaves your device.</output>
      <Elapsed startedAt={startedAt} />
    </p>
  );
}
