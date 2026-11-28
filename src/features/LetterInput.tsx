import { useId } from 'react';
import { Eraser, FileText, History, ScanText } from 'lucide-react';
import { Button } from '../ui/Button';
import { SectionCard } from '../ui/SectionCard';
import type { NanoAvailability } from '../lib/nano';
import { SAMPLES } from './samples';
import type { ReadMode } from './useLetterGate';

interface Props {
  raw: string;
  busy: boolean;
  readMode: ReadMode;
  /** Reading can run in this browser and build (on the device, or in the cloud when the cloud steps are on). */
  canRead: boolean;
  nano: NanoAvailability;
  /** A saved answer exists for the loaded sample and this browser cannot read it now. */
  recordedOffered: boolean;
  sampleError: string | null;
  onChange: (value: string) => void;
  onAnalyze: () => void;
  onShowRecorded: () => void;
  onClear: () => void;
  onSample: (file: string) => void;
}

/**
 * Measured in Chrome on 28 Nov 2026: German text costs about 2.7 characters per token and the on-device model has a
 * 9,216-token window, so about 20,000 characters fit. Above this the screen warns before the reader waits for a failure.
 */
const LONG_LETTER_CHARS = 15_000;

function readHint(readMode: ReadMode, canRead: boolean, nano: NanoAvailability): string {
  if (readMode === 'device') return 'Nothing is uploaded. The letter is read by the AI on this device.';
  if (!canRead) {
    // The cloud steps are switched off in this build, so without a model on the device there is nothing to read with.
    return nano === 'downloadable' || nano === 'downloading'
      ? 'The on-device AI is not downloaded yet. Use the download button at the top (a few GB, once). It runs on your device, so the letter never leaves it.'
      : 'This browser has no on-device AI. Use Chrome on a computer (version 139 or newer), or see a recorded read of a sample below.';
  }
  if (nano === 'downloadable' || nano === 'downloading') {
    return 'The on-device AI is not downloaded yet (see the top of the page). Until it is, reading uses the cloud: only the masked text shown on the right is sent, and only when you press the button.';
  }
  return 'There is no on-device AI here, so reading uses the cloud. Only the masked text shown on the right is sent, and only when you press the button.';
}

export function LetterInput({ raw, busy, readMode, canRead, nano, recordedOffered, sampleError, onChange, onAnalyze, onShowRecorded, onClear, onSample }: Props) {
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
          {readHint(readMode, canRead, nano)}
        </p>
        {raw.length > LONG_LETTER_CHARS && (
          <output className="field__hint">
            This text is long ({raw.length.toLocaleString('en-GB')} characters). A letter is usually under 5,000, and the
            AI on this device cannot read much more than 20,000. If it fails, paste only the letter itself.
          </output>
        )}
      </div>

      <div className="row">
        <Button
          tone="primary"
          icon={<ScanText className="icon" aria-hidden="true" />}
          loading={busy}
          pendingLabel="Reading..."
          disabled={raw.trim() === '' || !canRead}
          onClick={onAnalyze}
        >
          {readMode === 'device' || !canRead ? 'Read the letter' : 'Read with the cloud'}
        </Button>
        <Button icon={<Eraser className="icon" aria-hidden="true" />} onClick={onClear} disabled={raw === ''}>
          Clear
        </Button>
      </div>

      {recordedOffered && (
        <div className="stack stack--tight">
          <div>
            <Button tone="neutral" icon={<History className="icon" aria-hidden="true" />} disabled={busy} onClick={onShowRecorded}>
              See a recorded read of this sample
            </Button>
          </div>
          <p className="field__hint">
            No on-device AI is ready in this browser. This replays the answer the on-device model gave for this fictional
            letter on the author&rsquo;s laptop. Hiding personal data, the proof sentences and the wording run for real now.
          </p>
        </div>
      )}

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
