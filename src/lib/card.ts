/**
 * The "letter card": what the AI found in the letter, in a small fixed shape.
 *
 * The AI only proposes values (kind, sender, dates, amounts). Code decides everything else:
 * it finds the supporting sentence in the letter, flags values that appear nowhere, and builds the English wording
 * (see view.ts). That keeps the answer short (fast on a slow CPU), in English, and checkable.
 *
 * The same JSON schema is used on the device (responseConstraint) and in the cloud (responseSchema).
 */

export const LETTER_KINDS = [
  'payment request',
  'payment reminder',
  'request for documents',
  'official decision',
  'appointment',
  're-registration',
  'cost statement',
  'other',
] as const;

export interface LetterCard {
  letter_kind: string;
  /** Name of the organisation that wrote the letter, as written. */
  sender: string;
  /** Dates (ISO) by which the reader must act or after which something happens. */
  deadlines: { date: string }[];
  /** Sums the reader has to pay or receive. */
  amounts: { amount: number; currency: string }[];
}

export type JsonSchema = { [key: string]: unknown };

export const CARD_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    letter_kind: { type: 'string', enum: [...LETTER_KINDS] },
    sender: { type: 'string' },
    deadlines: {
      type: 'array',
      items: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'] },
    },
    amounts: {
      type: 'array',
      items: { type: 'object', properties: { amount: { type: 'number' } }, required: ['amount'] },
    },
  },
  required: ['letter_kind', 'sender', 'deadlines', 'amounts'],
};

function str(x: unknown): string {
  return typeof x === 'string' ? x.trim() : '';
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** Accepts YYYY-MM-DD or DD.MM.YYYY and returns YYYY-MM-DD; anything else is returned unchanged. */
export function toIsoDate(input: string): string {
  const s = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return s;
}

const STREET_WORD = /(stra(ß|ss)e|str\.|platz|weg|allee|gasse|ring|damm|ufer)$/i;

/**
 * The small on-device model sometimes returns the whole letterhead as "sender" (name, then street, postcode, town).
 * Keep only the organisation: first line, cut at the first word with a digit (house number or postcode),
 * and drop the street word just before it. Seen on 27 Nov 2026 with the hosted app.
 */
export function cleanSender(raw: string): string {
  const firstLine = raw.split(/\r?\n/).map((l) => l.trim()).find((l) => l !== '') ?? '';
  const words = firstLine.split(/\s+/);
  const digitAt = words.findIndex((w) => /\d/.test(w));
  if (digitAt <= 0) return words.join(' ').slice(0, 80);
  const end = STREET_WORD.test(words[digitAt - 1] ?? '') ? digitAt - 1 : digitAt;
  return words.slice(0, end).join(' ').slice(0, 80);
}

/**
 * A number from the model. Numbers pass through. Text is read the German way ("1.826,12" is 1826.12), because a small
 * model sometimes copies the amount as the letter writes it instead of with a dot as decimal point.
 */
export function parseAmount(x: unknown): number {
  if (typeof x === 'number') return x;
  if (typeof x !== 'string') return Number.NaN;
  const s = x.replace(/[€\s]|EUR|Euro/giu, '');
  if (/^\d{1,3}(?:\.\d{3})*,\d{1,2}$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return Number(s);
}

/** Turns the model's JSON text into a LetterCard. Throws an Error with a plain message if it cannot. */
export function parseCard(raw: string): LetterCard {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('The model answer was not valid JSON.');
  }
  if (!isRecord(data)) throw new Error('The model answer had the wrong shape.');

  const kind = str(data.letter_kind);
  const deadlines = (Array.isArray(data.deadlines) ? data.deadlines : [])
    .filter(isRecord)
    .map((d) => ({ date: toIsoDate(str(d.date)) }))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date));

  const amounts = (Array.isArray(data.amounts) ? data.amounts : [])
    .filter(isRecord)
    .map((a) => ({ amount: parseAmount(a.amount), currency: 'EUR' }))
    .filter((a) => Number.isFinite(a.amount) && a.amount > 0);

  return {
    letter_kind: (LETTER_KINDS as readonly string[]).includes(kind) ? kind : 'other',
    sender: cleanSender(str(data.sender)),
    deadlines,
    amounts,
  };
}

// ---------- evidence: find the sentence in the letter that contains the value ----------

export const MONTHS_DE = [
  'januar',
  'februar',
  'märz',
  'april',
  'mai',
  'juni',
  'juli',
  'august',
  'september',
  'oktober',
  'november',
  'dezember',
];

const MAX_QUOTE = 240;

/** A sentence does not end at "5." when a month name follows: "Am 5. Januar 2027 endet die Frist." */
const SENTENCE_BREAK = new RegExp(
  `(?<=[.!?:])\\s+(?!(?:${MONTHS_DE.map((m) => m[0].toUpperCase() + m.slice(1)).join('|')})\\b)(?=[A-ZÄÖÜ])`,
  'u',
);

/** Splits a letter into lines and sentences. A date such as 15.12.2026 stays in one piece. */
export function sentences(letter: string): string[] {
  return letter
    .split(/\n+/)
    .flatMap((line) => line.split(SENTENCE_BREAK))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s !== '');
}

const edge = (core: string) => new RegExp(`(?<![\\d.])${core}(?![\\d])`, 'iu');

/** The ways a German letter may write an ISO date. */
export function dateForms(iso: string): RegExp[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return [];
  const [, y, mo, d] = m;
  const day = String(Number(d));
  const month = String(Number(mo));
  const name = MONTHS_DE[Number(mo) - 1];
  return [edge(`0?${day}\\.\\s?0?${month}\\.\\s?${y}`), edge(`0?${day}\\.\\s?${name}\\s+${y}`)];
}

/** The ways a German letter may write an amount: 814,20 or 1.826,12 or 55,00 or 55. */
export function amountForms(amount: number): RegExp[] {
  const fixed = amount.toFixed(2);
  const [whole, cents] = fixed.split('.');
  const withThousands = Number(whole).toLocaleString('de-DE');
  const forms = new Set([`${withThousands},${cents}`, `${whole},${cents}`]);
  if (cents === '00') {
    forms.add(withThousands);
    forms.add(whole);
  }
  return [...forms].map((f) => new RegExp(`(?<![\\d.,])${f.replace(/\./g, '\\.')}(?![\\d]|,\\d)`, 'u'));
}

/** A sum written with a thousands dot and decimal comma, as a German letter does: 1.826,12 */
const THOUSANDS_SUM = /(?<![\d.,])\d{1,3}(?:\.\d{3})+,\d{2}(?!\d)/g;

/**
 * Seen on 28 Nov 2026: for "1.826,12" and "1.440,00" the small on-device model answered 1.82612 and 1.44000 (it kept
 * the thousands dot as a decimal point). If a sum from the model is nowhere in the letter, but it is exactly such a
 * misreading of a sum that IS in the letter, return the letter's own figure. Otherwise return null.
 */
export function repairThousands(amount: number, letter: string): number | null {
  for (const token of letter.match(THOUSANDS_SUM) ?? []) {
    const misread = Number(token.replace(',', ''));
    if (Math.abs(misread - amount) < 1e-9) return Number(token.replace(/\./g, '').replace(',', '.'));
  }
  return null;
}

export function firstSentenceWith(letter: string, patterns: RegExp[]): string | null {
  for (const s of sentences(letter)) {
    if (patterns.some((p) => p.test(s))) return s.length > MAX_QUOTE ? `${s.slice(0, MAX_QUOTE)}...` : s;
  }
  return null;
}

/** Whole days from `now` to the ISO date (negative if it is in the past); null if the date is not ISO. */
export function daysUntil(iso: string, now: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

/** Enough to show something useful? */
export function isUsableCard(card: LetterCard): boolean {
  return card.deadlines.length > 0 || card.amounts.length > 0 || card.sender !== '';
}
