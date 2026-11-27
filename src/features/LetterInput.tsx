import { useId } from 'react';
import { Eraser, FileText, ScanText } from 'lucide-react';
import { Button } from '../ui/Button';
import { SectionCard } from '../ui/SectionCard';
import { SAMPLES } from './samples';
import type { ReadMode } from './useLetterGate';

interface Props {
  raw: string;
  busy: boolean;
  readMode: ReadMode;
  sampleError: string | null;
  onChange: (value: string) => void;
  onAnalyze: () => void;
  onClear: () => void;
  onSample: (file: string) => void;
}

export function LetterInput({ raw, busy, readMode, sampleError, onChange, onAnalyze, onClear, onSample }: Props) {
  const textId = useId();
  const hintId = useId();
  return (
    <SectionCard title="Your letter">
      <div className="field">
        <label className="field__label" htmlFor={textId}>
          German letter text
        </label>
        <textarea
          id={textId}
          className="textarea"
          value={raw}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hintId}
          spellCheck={false}
          placeholder="Paste the text of the letter here"
        />
        <p className="field__hint" id={hintId}>
          {readMode === 'device'
            ? 'Nothing is uploaded. The letter is read by the AI on this device.'
            : 'There is no on-device AI here, so reading uses the cloud. Only the masked text shown on the right is sent, and only when you press the button.'}
        </p>
      </div>

      <div className="row">
        <Button
          tone="primary"
          icon={<ScanText className="icon" aria-hidden="true" />}
          loading={busy}
          pendingLabel="Reading..."
          disabled={raw.trim() === ''}
          onClick={onAnalyze}
        >
          {readMode === 'device' ? 'Read the letter' : 'Read with the cloud'}
        </Button>
        <Button icon={<Eraser className="icon" aria-hidden="true" />} onClick={onClear} disabled={raw === ''}>
          Clear
        </Button>
      </div>

      <div className="stack stack--tight">
        <p className="eyebrow">Or try a fictional sample</p>
        <div className="action-list">
          {SAMPLES.map((s) => (
            <Button key={s.file} tone="quiet" icon={<FileText className="icon" aria-hidden="true" />} onClick={() => onSample(s.file)}>
              {s.label}
            </Button>
          ))}
        </div>
        {sampleError && (
          <p className="note" role="alert">
            {sampleError}
          </p>
        )}
      </div>
    </SectionCard>
  );
}
