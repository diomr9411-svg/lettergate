import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '../ui/Button';
import { Callout } from '../ui/Callout';
import { LoadingBlock } from '../ui/LoadingBlock';
import { SectionCard } from '../ui/SectionCard';
import { restore } from '../lib/redact';
import { WhereBadge } from './WhereBadge';
import { ERROR_COPY } from './messages';
import type { CloudState } from './useLetterGate';

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      /* clipboard blocked: the text can still be selected by hand */
    }
  };
  return (
    <Button
      tone="quiet"
      icon={done ? <Check className="icon" aria-hidden="true" /> : <Copy className="icon" aria-hidden="true" />}
      onClick={() => void copy()}
      aria-label={label}
    >
      {done ? 'Copied' : 'Copy'}
    </Button>
  );
}

export function CloudAnswer({ cloud, onRetry }: { cloud: CloudState; onRetry: () => void }) {
  if (cloud.phase === 'idle') return null;

  if (cloud.phase === 'working') {
    return (
      <SectionCard title="Deeper help">
        <LoadingBlock label="Asking the cloud with the masked text" tall />
      </SectionCard>
    );
  }

  if (cloud.phase === 'error' && cloud.error) {
    const copy = ERROR_COPY[cloud.error.code];
    // The same request would be refused again (not offered on this plan, or too long): no retry button.
    const retryable = cloud.error.code !== 'cloud-unavailable' && cloud.error.code !== 'too-long';
    return (
      <Callout tone="error" title={copy.title}>
        <p>{copy.body}</p>
        {retryable && (
          <div>
            <Button onClick={onRetry}>Try again</Button>
          </div>
        )}
      </Callout>
    );
  }

  if (!cloud.answer) return null;
  const show = (s: string) => restore(s, cloud.items);
  const a = cloud.answer;
  return (
    <SectionCard title="Deeper help" aside={<WhereBadge where="in_cloud" />}>
      {a.explanation_en !== '' && <p className="answer-text">{show(a.explanation_en)}</p>}

      {a.checklist.length > 0 && (
        <div className="stack">
          <h3 className="eyebrow">Checklist</h3>
          <ol className="checklist">
            {a.checklist.map((c, i) => (
              <li key={i}>{show(c)}</li>
            ))}
          </ol>
        </div>
      )}

      {a.reply_de !== '' && (
        <div className="stack">
          <div className="item__head">
            <h3 className="eyebrow">Reply draft, German</h3>
            <CopyButton text={show(a.reply_de)} label="Copy the German reply draft" />
          </div>
          <p className="reply">{show(a.reply_de)}</p>
          {a.reply_en !== '' && <p className="note">In English: {show(a.reply_en)}</p>}
        </div>
      )}

      {a.caveats.length > 0 && (
        <div className="stack stack--tight">
          <h3 className="eyebrow">Keep in mind</h3>
          <ul className="stack stack--tight">
            {a.caveats.map((c, i) => (
              <li className="note" key={i}>
                {show(c)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="note">
        The cloud saw only the masked text. The real names and numbers above were put back on this device. This is not
        legal advice.
      </p>
    </SectionCard>
  );
}
