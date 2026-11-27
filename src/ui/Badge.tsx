import type { ReactNode } from 'react';
import { cx } from './cx';

export type BadgeTone = 'device' | 'cloud' | 'success' | 'warning' | 'danger' | 'primary' | 'neutral';

/** A badge always has text. Colour only repeats what the words and the icon already say. */
export function Badge({ tone = 'neutral', icon, children }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={cx('badge', `badge--${tone}`)}>
      {icon}
      <span>{children}</span>
    </span>
  );
}
