import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export function SectionCard({
  title,
  aside,
  children,
  className,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  return (
    <section className={cx('card', className)} aria-labelledby={titleId}>
      <header className="card__header">
        <h2 className="card__title" id={titleId}>
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
