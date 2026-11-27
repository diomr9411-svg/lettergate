/**
 * Gate G1: can Gemini Nano (Chrome's built-in model) read German letters?
 * Runs the five synthetic letters, once raw and once masked, with a JSON schema,
 * and scores the deadline and the main amount against samples/gold.json.
 * Everything runs inside this browser tab. Nothing is sent anywhere.
 */
import { redact } from './lib/redact';
import { getNano, nanoAvailability, type NanoCreateOptions } from './lib/nano';

interface GoldLetter {
  file: string;
  deadlines: { date: string }[];
  amounts: { amount: number }[];
}

interface NanoOutput {
  deadlines?: { date?: string }[];
  amounts?: { amount?: number }[];
}

const SYSTEM =
  'You read German official letters for an international student. ' +
  'Answer ONLY with JSON that matches the schema. Use only facts written in the letter. ' +
  'Write every date as YYYY-MM-DD. Amounts are numbers with a dot as decimal point and no thousands separator. ' +
  'For every deadline and amount copy the exact sentence or phrase from the letter into "quote". ' +
  'If something is not in the letter, use an empty string or an empty list. ' +
  'Write "what", "action_required", "consequence" and "summary_en" in simple English. Do not give legal advice. ' +
  'Placeholders such as [PERSON_1] stand for hidden personal data; leave them as they are.';

const SCHEMA = {
  type: 'object',
  properties: {
    letter_type: { type: 'string' },
    sender: { type: 'string' },
    action_required: { type: 'string' },
    deadlines: {
      type: 'array',
      items: {
        type: 'object',
        properties: { date: { type: 'string' }, what: { type: 'string' }, quote: { type: 'string' } },
        required: ['date', 'what', 'quote'],
      },
    },
    amounts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          amount: { type: 'number' },
          currency: { type: 'string' },
          what: { type: 'string' },
          quote: { type: 'string' },
        },
        required: ['amount', 'currency', 'what', 'quote'],
      },
    },
    objection_period: { type: 'string' },
    consequence: { type: 'string' },
    summary_en: { type: 'string' },
  },
  required: ['letter_type', 'sender', 'action_required', 'deadlines', 'amounts', 'objection_period', 'consequence', 'summary_en'],
};

const BASE: NanoCreateOptions = {
  expectedInputs: [{ type: 'text', languages: ['de', 'en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};
const RUN_TIMEOUT_MS = 180_000;

const el = (id: string) => document.getElementById(id) as HTMLElement;
const log = (msg: string) => {
  el('log').textContent += `${msg}\n`;
};

async function check(): Promise<void> {
  const parts: string[] = [];
  parts.push(`Prompt API present: ${getNano() ? 'yes' : 'NO'}`);
  parts.push(`English text: ${await nanoAvailability({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] })}`);
  parts.push(`German in, English out: ${await nanoAvailability(BASE)}`);
  el('status').textContent = parts.join(' | ');
}

async function download(): Promise<void> {
  const nano = getNano();
  if (!nano) {
    el('status').textContent = 'Prompt API is missing in this browser.';
    return;
  }
  el('status').textContent = 'Starting (the first time this downloads the model)...';
  try {
    const session = await nano.create({
      ...BASE,
      initialPrompts: [{ role: 'system', content: SYSTEM }],
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          const loaded = (e as ProgressEvent).loaded;
          el('progress').textContent = `Downloading: ${Math.round(loaded * 100)}%`;
        });
      },
    });
    session.destroy();
    el('status').textContent = `Model ready. ${await nanoAvailability(BASE)}`;
  } catch (err) {
    el('status').textContent = `Could not start the model: ${String(err)}`;
  }
}

const closeEnough = (a: number, b: number) => Math.abs(a - b) < 0.005;

async function runAll(): Promise<void> {
  const nano = getNano();
  if (!nano) {
    el('status').textContent = 'Prompt API is missing in this browser.';
    return;
  }
  const gold = (await (await fetch('/samples/gold.json')).json()) as { letters: GoldLetter[] };
  const tbody = el('rows');
  tbody.innerHTML = '';
  const tally: Record<string, { n: number; dOk: number; aOk: number; aN: number; secs: number; fail: number }> = {
    raw: { n: 0, dOk: 0, aOk: 0, aN: 0, secs: 0, fail: 0 },
    masked: { n: 0, dOk: 0, aOk: 0, aN: 0, secs: 0, fail: 0 },
  };

  for (const g of gold.letters) {
    const raw = (await (await fetch(`/samples/${g.file}`)).text()).replace(/\r\n/g, '\n');
    for (const mode of ['raw', 'masked'] as const) {
      const input = mode === 'masked' ? redact(raw).masked : raw;
      el('progress').textContent = `Running ${g.file} (${mode})...`;
      const t0 = performance.now();
      let row: string[];
      const t = tally[mode];
      t.n++;
      try {
        const session = await nano.create({ ...BASE, initialPrompts: [{ role: 'system', content: SYSTEM }] });
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), RUN_TIMEOUT_MS);
        let text: string;
        try {
          text = await session.prompt(`Letter:\n<<<\n${input}\n>>>`, { responseConstraint: SCHEMA, signal: ctrl.signal });
        } finally {
          clearTimeout(timer);
          session.destroy();
        }
        const secs = (performance.now() - t0) / 1000;
        const out = JSON.parse(text) as NanoOutput;
        const dates = (out.deadlines ?? []).map((d) => d.date ?? '');
        const amounts = (out.amounts ?? []).map((a) => Number(a.amount));
        const dOk = g.deadlines.every((d) => dates.includes(d.date));
        const main = g.amounts[0]?.amount;
        const aOk = main === undefined ? null : amounts.some((a) => closeEnough(a, main));
        t.secs += secs;
        if (dOk) t.dOk++;
        if (aOk !== null) {
          t.aN++;
          if (aOk) t.aOk++;
        }
        row = [g.file, mode, secs.toFixed(1), dOk ? 'OK' : 'WRONG', aOk === null ? '-' : aOk ? 'OK' : 'WRONG', dates.join(', ') || '-'];
        log(`${g.file} ${mode}: ${text}`);
      } catch (err) {
        t.fail++;
        row = [g.file, mode, ((performance.now() - t0) / 1000).toFixed(1), 'ERROR', 'ERROR', String(err).slice(0, 100)];
        log(`${g.file} ${mode}: ERROR ${String(err)}`);
      }
      const tr = document.createElement('tr');
      for (const cell of row) {
        const td = document.createElement('td');
        td.textContent = cell;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  }

  const line = (mode: string) => {
    const t = tally[mode];
    const ran = t.n - t.fail;
    return `${mode}: deadline ${t.dOk}/${t.n}, amount ${t.aOk}/${t.aN}, errors ${t.fail}, average ${(ran ? t.secs / ran : 0).toFixed(1)} s per letter`;
  };
  el('progress').textContent = '';
  el('summary').textContent = `G1 SUMMARY | ${line('raw')} | ${line('masked')}`;
}

el('check').addEventListener('click', () => void check());
el('download').addEventListener('click', () => void download());
el('run').addEventListener('click', () => void runAll());
void check();
