import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { Callout } from './Callout';

interface State {
  failed: boolean;
}

/**
 * The last safety net: if a screen throws while rendering, show a plain message and a way back instead of a blank page.
 * It never sends anything anywhere; the error stays in the browser console.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('LetterGate screen error', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page page--single">
        <Callout tone="error" title="Something went wrong on this screen">
          <p>
            The page stopped itself instead of showing something wrong. Reload it and try again. If it happens again
            with the same text, remove unusual characters from the text and paste it again.
          </p>
          <div>
            <Button tone="primary" onClick={() => window.location.reload()}>
              Reload the page
            </Button>
          </div>
        </Callout>
      </main>
    );
  }
}
