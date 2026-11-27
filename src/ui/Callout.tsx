import type { ReactNode } from 'react';
import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { cx } from './cx';

type Tone = 'info' | 'warning' | 'error';

const ICONS = { info: Info, warning: TriangleAlert, error: CircleAlert } as const;

/** A message that says what happened and points at the fix (children can hold the action). */
export function Callout({ tone = 'info', title, children }: { tone?: Tone; title: string; children?: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div className={cx('callout', tone !== 'info' && `callout--${tone}`)} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon className="icon icon--lg" aria-hidden="true" />
      <div className="callout__body">
        <p className="callout__title">{title}</p>
        {children}
      </div>
    </div>
  );
}
