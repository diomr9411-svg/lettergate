import { useId, type ReactNode } from 'react';
import { Info } from 'lucide-react';

/** The page description lives behind an info button, not in a paragraph under the title. */
export function InfoPopover({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <button type="button" className="icon-button" popoverTarget={id} aria-label={label}>
        <Info className="icon icon--lg" aria-hidden="true" />
      </button>
      <div id={id} popover="auto" className="popover">
        <div className="stack">{children}</div>
      </div>
    </>
  );
}
