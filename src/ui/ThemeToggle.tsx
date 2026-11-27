import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';

function stored(): Theme | null {
  try {
    const value = localStorage.getItem('lettergate-theme');
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Applies the saved choice before the first paint. Without a saved choice the system setting wins. */
export function applySavedTheme(): void {
  const saved = stored();
  if (saved) document.documentElement.dataset.theme = saved;
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => stored() ?? systemTheme());
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const toggle = () => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('lettergate-theme', next);
    } catch {
      /* private window: the choice just is not remembered */
    }
    setTheme(next);
  };
  return (
    <button type="button" className="icon-button" onClick={toggle} aria-label={`Switch to ${next} theme`}>
      {theme === 'dark' ? <Sun className="icon icon--lg" aria-hidden="true" /> : <Moon className="icon icon--lg" aria-hidden="true" />}
    </button>
  );
}
