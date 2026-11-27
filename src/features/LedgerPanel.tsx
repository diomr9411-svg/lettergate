import { SectionCard } from '../ui/SectionCard';
import { formatPercent, formatSeconds } from '../lib/format';
import { summarize, type LedgerEntry } from '../lib/ledger';
import { WhereBadge } from './WhereBadge';

export function LedgerPanel({ entries }: { entries: LedgerEntry[] }) {
  const s = summarize(entries);
  return (
    <SectionCard title="Privacy ledger">
      <div className="stats">
        <div className="stat">
          <span className="eyebrow">Steps on your device</span>
          <span className="stat__value">
            {s.local} of {s.steps}
          </span>
          <span className="note">{formatPercent(s.localShare)}</span>
        </div>
        <div className="stat">
          <span className="eyebrow">Characters sent</span>
          <span className="stat__value">{s.charsSent.toLocaleString('en-GB')}</span>
          <span className="note">to the cloud</span>
        </div>
        <div className="stat">
          <span className="eyebrow">Items hidden</span>
          <span className="stat__value">{s.itemsBlocked}</span>
          <span className="note">before any model</span>
        </div>
      </div>

      <ol className="ledger" aria-label="Steps, in order">
        {entries.map((e) => (
          <li className="ledger__row" key={e.id}>
            <span className="fact__value">{e.step}</span>
            <WhereBadge where={e.where} />
            <span className="ledger__meta tabular">
              {e.mode ? `${e.mode} · ` : ''}
              {e.charsSent.toLocaleString('en-GB')} characters sent &middot; {formatSeconds(e.ms)}
            </span>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}
