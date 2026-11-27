import type { ReactNode } from 'react';

/** An empty state always carries the primary action. */
export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <h2 className="empty__title">{title}</h2>
      {children}
    </div>
  );
}
