import { cx } from './cx';
import { useDelayedFlag } from './useDelayedFlag';

/**
 * A skeleton in the shape of what is coming. It holds its room at once, is announced to screen readers at once,
 * and becomes visible only after 250 ms, so a fast answer shows nothing.
 */
export function LoadingBlock({ label, tall = false }: { label: string; tall?: boolean }) {
  const visible = useDelayedFlag(true);
  return (
    <div>
      <output className="sr-only">{label}</output>
      <div className={cx('skeleton-block', visible && 'is-visible')} aria-hidden="true">
        <div className="skeleton skeleton--short" />
        <div className={cx('skeleton', tall && 'skeleton--tall')} />
        <div className="skeleton" />
      </div>
    </div>
  );
}
