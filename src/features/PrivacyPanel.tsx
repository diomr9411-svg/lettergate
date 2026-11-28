import { useId, useState, type FormEvent } from 'react';
import { Cloud, EyeOff, X } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SectionCard } from '../ui/SectionCard';
import type { MaskedLetter } from '../lib/mask';
import { DEEP_TASKS, type DeepTask } from '../lib/prompts';
import type { ItemKind } from '../lib/redact';

interface Props {
  masked: MaskedLetter;
  hidden: string[];
  cloudReason: string | null;
  workingTask: DeepTask | null;
  onAddHidden: (term: string) => void;
  onRemoveHidden: (term: string) => void;
  onAsk: (task: DeepTask) => void;
}

const KIND_LABEL: Record<ItemKind, string> = {
  PERSON: 'names',
  ADDRESS: 'address parts',
  ID: 'numbers and codes',
  IBAN: 'bank accounts',
  EMAIL: 'e-mail addresses',
  PHONE: 'phone numbers',
  DOB: 'birth dates',
};

function MaskedPreview({ text }: { text: string }) {
  const parts = text.split(/(\[[A-Z]+_\d+\])/g);
  return (
    // A scrollable box must be reachable by keyboard (axe: scrollable-region-focusable), so it takes focus.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <section className="mask-preview" tabIndex={0} aria-label="The masked letter text that would be sent">
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="placeholder">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </section>
  );
}

export function PrivacyPanel({ masked, hidden, cloudReason, workingTask, onAddHidden, onRemoveHidden, onAsk }: Props) {
  const fieldId = useId();
  const [term, setTerm] = useState('');

  const counts = new Map<ItemKind, number>();
  for (const item of masked.items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onAddHidden(term);
    setTerm('');
  };

  return (
    <SectionCard title="What would leave your device">
      <p>
        Nothing leaves your device unless you press a cloud button below. If you do, only the masked text shown here is
        sent.
      </p>

      <div className="stack stack--tight">
        <div className="chip-list">
          {masked.items.length === 0 && <Badge>No personal items found yet</Badge>}
          {[...counts.entries()].map(([kind, n]) => (
            <Badge key={kind} tone="primary" icon={<EyeOff className="icon" aria-hidden="true" />}>
              {n} {KIND_LABEL[kind]} hidden
            </Badge>
          ))}
        </div>
        <progress
          className="meter"
          value={masked.charsMasked}
          max={Math.max(masked.charsOriginal, 1)}
          aria-label="Share of the letter that would be sent"
        />
        <p className="note tabular">
          {masked.charsMasked.toLocaleString('en-GB')} of {masked.charsOriginal.toLocaleString('en-GB')} characters would be sent.
        </p>
      </div>

      <MaskedPreview text={masked.masked} />

      <form className="field" onSubmit={submit}>
        <label className="field__label" htmlFor={fieldId}>
          Hide another word or phrase
        </label>
        <div className="input-row">
          <input
            id={fieldId}
            className="input"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            autoComplete="off"
            placeholder="For example a name the rules missed"
          />
          <Button type="submit" disabled={term.trim().length < 3}>
            Hide it
          </Button>
        </div>
        {hidden.length > 0 && (
          <ul className="chip-list" aria-label="Words you chose to hide">
            {hidden.map((h) => (
              <li className="chip" key={h}>
                <span>{h}</span>
                <button type="button" className="chip__remove" onClick={() => onRemoveHidden(h)} aria-label={`Stop hiding ${h}`}>
                  <X className="icon" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      <div className="stack stack--tight">
        <h3 className="eyebrow">Ask the cloud (optional)</h3>
        <div className="action-list">
          {(Object.keys(DEEP_TASKS) as DeepTask[]).map((task) => (
            <Button
              key={task}
              tone={task === 'explain' ? 'primary' : 'neutral'}
              icon={<Cloud className="icon" aria-hidden="true" />}
              loading={workingTask === task}
              pendingLabel="Asking the cloud..."
              disabled={cloudReason !== null || masked.masked.trim() === '' || workingTask !== null}
              onClick={() => onAsk(task)}
            >
              {DEEP_TASKS[task].label}
            </Button>
          ))}
        </div>
        <p className="note">
          {cloudReason ?? 'The cloud sees only the masked text above. Your real names are put back on this device.'}
        </p>
        {cloudReason === null && (
          <p className="note">
            Cloud help uses Google&rsquo;s free Gemini API. Under Google&rsquo;s terms for free use, text sent to it may be
            used to improve Google products and read by reviewers. So check the masked text above first, and hide
            anything that should not leave your device.
          </p>
        )}
      </div>
    </SectionCard>
  );
}
