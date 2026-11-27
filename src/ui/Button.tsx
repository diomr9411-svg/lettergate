import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cx } from './cx';
import { useDelayedFlag } from './useDelayedFlag';

type Tone = 'primary' | 'neutral' | 'quiet';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  /** Busy at once: a second press is ignored. The spinner shows only after 250 ms. */
  loading?: boolean;
  pendingLabel?: string;
  icon?: ReactNode;
}

export function Button({
  tone = 'neutral',
  loading = false,
  pendingLabel,
  icon,
  children,
  className,
  type = 'button',
  onClick,
  ...rest
}: ButtonProps) {
  const showSpinner = useDelayedFlag(loading);
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  return (
    <button
      type={type}
      className={cx('button', `button--${tone}`, className)}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={handleClick}
      {...rest}
    >
      {showSpinner ? <LoaderCircle className="icon icon--spin" aria-hidden="true" /> : icon}
      <span>{loading && pendingLabel ? pendingLabel : children}</span>
    </button>
  );
}
