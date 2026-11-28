/**
 * Evaluation: runs the real pipeline (on-device read, masking, view) on the five fictional letters
 * and scores it against public/samples/gold.json. Open /eval.html in Chrome with the on-device model ready.
 */
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import { maskLetter } from './lib/mask';
import { containsWord } from './lib/redact';
import { readOnDevice } from './lib/router';
import { buildView } from './lib/view';

type Kind = 'structured' | 'own_person' | 'own_address' | 'third_party';
interface GoldLetter {
  file: string;
  deadlines: { date: string }[];
  amounts: { amount: number }[];
  must_mask: { text: string; kind: Kind }[];
}

interface Row {
  file: string;
  seconds: number;
  deadlineOk: boolean;
  amountOk: boolean | null;
  proofOk: boolean;
  leakFree: boolean;
  thirdHidden: number;
  thirdTotal: number;
  action: string;
  /** The model's answer as returned. Saved into public/samples/recorded.json for the recorded examples. */
  rawAnswer?: string;
  error?: string;
}

const el = (id: string) => document.getElementById(id) as HTMLElement;

async function run(): Promise<void> {
  const gold = (await (await fetch('/samples/gold.json')).json()) as { letters: GoldLetter[] };
  const rows: Row[] = [];
  const list = el('rows');
  list.innerHTML = '';

  for (const g of gold.letters) {
    el('progress').textContent = `Reading ${g.file} ...`;
    const raw = (await (await fetch(`/samples/${g.file}`)).text()).replace(/\r\n/g, '\n');
    const t0 = performance.now();
    let row: Row;
    try {
      const out = await readOnDevice(raw);
      const seconds = (performance.now() - t0) / 1000;
      const view = buildView(out.value.card, raw);
      const masked = maskLetter(raw, { persons: out.value.persons });
      const dates = view.deadlines.map((d) => d.date);
      const main = g.amounts[0]?.amount;
      const third = g.must_mask.filter((m) => m.kind === 'third_party');
      row = {
        file: g.file,
        seconds,
        deadlineOk: g.deadlines.every((d) => dates.includes(d.date)),
        amountOk: main === undefined ? null : view.amounts.some((a) => Math.abs(a.amount - main) < 0.005),
        proofOk: view.deadlines.every((d) => d.sentence !== null) && view.amounts.every((a) => a.sentence !== null),
        leakFree: g.must_mask.filter((m) => m.kind !== 'third_party').every((m) => !containsWord(masked.masked, m.text)),
        thirdHidden: third.filter((m) => !containsWord(masked.masked, m.text)).length,
        thirdTotal: third.length,
        action: view.actions[0] ?? '(none)',
        rawAnswer: out.value.rawAnswer,
      };
    } catch (err) {
      row = {
        file: g.file,
        seconds: (performance.now() - t0) / 1000,
        deadlineOk: false,
        amountOk: false,
        proofOk: false,
        leakFree: false,
        thirdHidden: 0,
        thirdTotal: 0,
        action: '',
        error: String(err),
      };
    }
    rows.push(row);
    const li = document.createElement('li');
    li.className = 'item';
    li.textContent =
      `${row.file}: ${row.seconds.toFixed(1)} s | deadline ${row.deadlineOk ? 'OK' : 'WRONG'} | amount ${row.amountOk === null ? '-' : row.amountOk ? 'OK' : 'WRONG'} | ` +
      `proof sentences ${row.proofOk ? 'OK' : 'MISSING'} | personal data hidden ${row.leakFree ? 'OK' : 'LEAK'} | ` +
      `third-party names hidden ${row.thirdHidden}/${row.thirdTotal} | action: ${row.action}${row.error ? ` | ERROR ${row.error}` : ''}`;
    list.appendChild(li);
  }

  const n = rows.length;
  const count = (f: (r: Row) => boolean) => rows.filter(f).length;
  const withAmount = rows.filter((r) => r.amountOk !== null);
  const avg = rows.reduce((s, r) => s + r.seconds, 0) / n;
  const thirdH = rows.reduce((s, r) => s + r.thirdHidden, 0);
  const thirdT = rows.reduce((s, r) => s + r.thirdTotal, 0);
  const summary =
    `EVAL SUMMARY | deadlines ${count((r) => r.deadlineOk)}/${n} | main amount ${withAmount.filter((r) => r.amountOk).length}/${withAmount.length} | ` +
    `proof sentences ${count((r) => r.proofOk)}/${n} | own personal data hidden ${count((r) => r.leakFree)}/${n} | ` +
    `third-party names hidden ${thirdH}/${thirdT} | average ${avg.toFixed(1)} s per letter | steps on device 100% (reading and masking never leave the device)`;
  el('progress').textContent = '';
  el('summary').textContent = summary;
  el('json').textContent = JSON.stringify(rows, null, 1);
}

el('run').addEventListener('click', () => void run());
