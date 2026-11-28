import { CalendarClock, CalendarPlus, CircleCheck, TriangleAlert } from 'lucide-react';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SectionCard } from '../ui/SectionCard';
import { formatDate, formatDays, formatMoney } from '../lib/format';
import { buildIcs } from '../lib/ics';
import { restore, type MaskedItem } from '../lib/redact';
import { hasFindings, type CardView } from '../lib/view';
import { WhereBadge } from './WhereBadge';
import type { CardWhere } from './useLetterGate';

interface Props {
  view: CardView;
  where: CardWhere;
  items: MaskedItem[];
}

function dayTone(days: number | null): BadgeTone {
  if (days === null) return 'neutral';
  if (days <= 7) return 'danger';
  if (days <= 14) return 'warning';
  return 'neutral';
}

/** The sentence of the letter (found by code, in German) that proves the value, or a warning when it is nowhere in the letter. */
function Proof({ sentence }: { sentence: string | null }) {
  if (sentence === null) {
    return (
      <span className="verify verify--warn">
        <TriangleAlert className="icon" aria-hidden="true" />
        Not found in the letter. Check it yourself.
      </span>
    );
  }
  return (
    <div className="stack stack--tight">
      <blockquote className="quote" lang="de">
        &ldquo;{sentence}&rdquo;
      </blockquote>
      <span className="verify verify--ok">
        <CircleCheck className="icon" aria-hidden="true" />
        Found in the letter
      </span>
    </div>
  );
}

/** Saves the deadlines as a calendar file. It is made on this device and handed to the reader; nothing is uploaded. */
function saveCalendar(view: CardView, sender: string) {
  const events = view.deadlines.flatMap((d) =>
    d.action === null
      ? []
      : [
          {
            uid: d.label,
            date: d.date,
            title: sender === '' ? d.action : `${d.action} (${sender})`,
            description: 'Added by LetterGate. Check the letter itself before you act.',
          },
        ],
  );
  const url = URL.createObjectURL(new Blob([buildIcs(events)], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lettergate-deadlines.ics';
  link.click();
  URL.revokeObjectURL(url);
}

export function ResultCard({ view, where, items }: Props) {
  const show = (s: string) => restore(s, items);
  const headline = [view.sender, view.kind].filter((s) => s !== '').map(show).join(' · ');
  return (
    <SectionCard title="What the letter says" aside={<WhereBadge where={where} />}>
      <div className="stack">
        {headline !== '' && <p className="muted">{headline}</p>}
        {view.actions.length > 0 && (
          <div className="fact fact--primary">
            <span className="eyebrow">What to do</span>
            <ul className="stack stack--tight">
              {view.actions.map((a) => (
                <li className="fact__value" key={a}>
                  {a}
                </li>
              ))}
            </ul>
            <div>
              <Button icon={<CalendarPlus className="icon" aria-hidden="true" />} onClick={() => saveCalendar(view, show(view.sender))}>
                Add to calendar
              </Button>
            </div>
          </div>
        )}
        {view.summary !== '' && <p>{show(view.summary)}</p>}
        {!hasFindings(view) && (
          <div className="fact">
            <span className="eyebrow">No deadline or amount found</span>
            <p>
              The read did not find a date to act on or a sum of money. That happens when the text is not a whole letter,
              or when the letter has no deadline. Check that the full letter is pasted, then read it again. Do not take
              this as &ldquo;nothing to do&rdquo;: read the letter itself.
            </p>
          </div>
        )}
      </div>

      {view.deadlines.length > 0 && (
        <div className="stack">
          <h3 className="eyebrow">Dates</h3>
          <ul className="item-list">
            {view.deadlines.map((d) => (
              <li className="item" key={d.date}>
                <div className="item__head">
                  <span className="item__main">{formatDate(d.date)}</span>
                  {d.days !== null && d.isAction && (
                    <Badge tone={dayTone(d.days)} icon={<CalendarClock className="icon" aria-hidden="true" />}>
                      {formatDays(d.days)}
                    </Badge>
                  )}
                </div>
                <p>{d.label}</p>
                <Proof sentence={d.sentence} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {view.amounts.length > 0 && (
        <div className="stack">
          <h3 className="eyebrow">Amounts</h3>
          <ul className="item-list">
            {view.amounts.map((a) => (
              <li className="item" key={a.amount}>
                <div className="item__head">
                  <span className="item__main">{formatMoney(a.amount, a.currency)}</span>
                </div>
                <p>{a.label}</p>
                {a.fixedFrom !== null && (
                  <p className="note">
                    The AI first wrote {formatMoney(a.fixedFrom, a.currency)}. That did not match the letter, so the
                    figure from the letter is shown.
                  </p>
                )}
                <Proof sentence={a.sentence} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {(view.objection !== null || view.consequence !== null) && (
        <div className="stack">
          {view.objection !== null && (
            <div className="fact">
              <span className="eyebrow">Objecting, the letter says (in German)</span>
              <blockquote className="quote" lang="de">
                &ldquo;{view.objection}&rdquo;
              </blockquote>
            </div>
          )}
          {view.consequence !== null && (
            <div className="fact">
              <span className="eyebrow">If you do nothing, the letter says (in German)</span>
              <blockquote className="quote" lang="de">
                &ldquo;{view.consequence}&rdquo;
              </blockquote>
            </div>
          )}
        </div>
      )}

      <p className="note">
        This explains what the letter says. It is not legal advice. The German sentences are the proof: check dates and
        amounts against them before you act, and ask the sender or your university&rsquo;s international office if you are
        unsure.
      </p>
    </SectionCard>
  );
}
