/**
 * From the AI's few values to what the reader sees. Everything here is plain code:
 * it finds the supporting German sentence, labels each deadline and amount in English, drops dates that are not
 * deadlines, and builds the "what to do" lines. The AI proposes; this code checks and words.
 */
import {
  amountForms,
  dateForms,
  daysUntil,
  firstSentenceWith,
  MONTHS_DE,
  repairThousands,
  sentences,
  type LetterCard,
} from './card';
import { formatDate, formatMoney } from './format';

export interface DeadlineView {
  date: string;
  /** English label, for example "Pay" or "Valid until". */
  label: string;
  /** The sentence of the letter that contains the date, or null if the date is nowhere in the letter. */
  sentence: string | null;
  days: number | null;
  /** True if the label is something the reader has to do. */
  isAction: boolean;
  /** The "what to do" line for this date, or null if the date is only information (for example "Valid until"). */
  action: string | null;
}

export interface AmountView {
  amount: number;
  currency: string;
  label: string;
  sentence: string | null;
  /** If the AI's number was a misreading that code corrected from the letter, what the AI had written; else null. */
  fixedFrom: number | null;
}

export interface CardView {
  kind: string;
  sender: string;
  /** One line per action, soonest first, for example "Pay 814.20 EUR by 10 December 2026". */
  actions: string[];
  deadlines: DeadlineView[];
  amounts: AmountView[];
  /** The letter's own sentence about objecting, in German, or null. */
  objection: string | null;
  /** The letter's own sentence about what happens if the reader does nothing, in German, or null. */
  consequence: string | null;
  summary: string;
}

const DEADLINE_LABELS: [RegExp, string, boolean][] = [
  [/gültig bis|gilt bis|läuft ab|endet/iu, 'Valid until', false],
  [/zurückzumeld|rückmeld|anmeld|einschreib|immatrikul/iu, 'Re-register', true],
  [/unterlagen|nachweis|einreich|vorlegen|vorzulegen|nachreich|übersend|zusenden|abgeben/iu, 'Send the documents', true],
  [/termin|erscheinen|vorsprechen|sprechzeit/iu, 'Attend', true],
  [/überweis|zahl|begleich|bezahl|entricht|fällig/iu, 'Pay', true],
  [/antwort|mitteil|stellungnahme|melden/iu, 'Reply', true],
];

const AMOUNT_LABELS: [RegExp, string][] = [
  [/säumnis|mahngeb|mahnkosten/iu, 'Late surcharge'],
  [/monatlich/iu, 'Monthly amount'],
  [/nachzahlung/iu, 'Additional payment'],
  [/vorauszahlung/iu, 'Advance payments you made'],
  [/gesamt|insgesamt/iu, 'Total'],
  [/semesterbeitrag/iu, 'Semester fee'],
  [/tatsächlich|kosten/iu, 'Actual costs'],
  [/offen|rückstand/iu, 'Open amount'],
  [/beitrag/iu, 'Fee'],
];

/** The amounts that are "the thing to pay", in order of preference. */
const PAYABLE = ['Total', 'Additional payment', 'Open amount', 'Semester fee', 'Fee'];

const OBJECTION = /widerspruch|rechtsbehelf|einwendung|klage erheben/iu;
const CONSEQUENCE =
  /säumniszuschl|mahngeb|exmatrikul|vollstreck|nach aktenlage|zwangsgeld|bußgeld|andernfalls|anderenfalls|ansonsten/iu;

/** A line such as "Musterstadt, 24.11.2026" is the date of the letter, not a deadline. */
const LETTER_DATE_LINE = /^[\p{L}\s.-]{2,40},\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{4}$/u;

const MONEY_IN_TEXT = /(?<![\d.,])(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\s?(?:EUR|€|Euro)/gu;

function label<T extends string>(sentence: string | null, rules: [RegExp, T, ...unknown[]][], fallback: T): { label: T; rule: [RegExp, T, ...unknown[]] | null } {
  if (sentence === null) return { label: fallback, rule: null };
  const rule = rules.find(([pattern]) => pattern.test(sentence));
  return { label: rule ? rule[1] : fallback, rule: rule ?? null };
}

const iso = (y: string, m: string, d: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;

const AFTER_BIS = '\\bbis\\s+(?:spätestens\\s+)?(?:zum\\s+)?(?:spätestens\\s+)?';
const NUMERIC_AFTER_BIS = new RegExp(`${AFTER_BIS}(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})`, 'giu');
const NAMED_AFTER_BIS = new RegExp(`${AFTER_BIS}(\\d{1,2})\\.\\s?(${MONTHS_DE.join('|')})\\s+(\\d{4})`, 'giu');
/** A date directly followed by "bis" starts a range ("vom 01.10.2026 bis 31.03.2027"), so what follows is not a deadline. */
const RANGE_BEFORE_BIS = /(?:\d{1,2}\.\s?\d{1,2}\.\s?\d{4}|\d{1,2}\.\s?\p{L}+\s+\d{4})\s+bis\b/iu;

/**
 * Dates the letter itself puts after "bis (zum / spätestens)". Ranges ("für die Zeit vom 01.10.2026 bis 31.03.2027")
 * are not deadlines and are skipped. Code finds these so that one wrong date from the AI cannot hide the real deadline.
 */
export function datesAfterBis(letter: string): string[] {
  const found = new Set<string>();
  for (const s of sentences(letter)) {
    if (RANGE_BEFORE_BIS.test(s)) continue;
    for (const m of s.matchAll(NUMERIC_AFTER_BIS)) found.add(iso(m[3], m[2], m[1]));
    for (const m of s.matchAll(NAMED_AFTER_BIS)) {
      const month = MONTHS_DE.indexOf(m[2].toLowerCase()) + 1;
      if (month > 0) found.add(iso(m[3], String(month), m[1]));
    }
  }
  return [...found];
}

/** The first real sentence (not a heading such as "Rechtsbehelfsbelehrung") that matches. */
function firstMatchingSentence(letter: string, pattern: RegExp): string | null {
  return sentences(letter).find((s) => s.split(' ').length >= 5 && pattern.test(s)) ?? null;
}

function moneyIn(sentence: string | null): number | null {
  if (sentence === null) return null;
  const m = [...sentence.matchAll(MONEY_IN_TEXT)][0];
  return m ? Number(`${m[1].replace(/\./g, '')}.${m[2]}`) : null;
}

/** Did the read find anything the reader can use (a date or a sum)? If not, the screen says so instead of showing an empty card. */
export function hasFindings(view: CardView): boolean {
  return view.deadlines.length > 0 || view.amounts.length > 0;
}

export function buildView(card: LetterCard, letter: string, now: Date = new Date()): CardView {
  // Deadlines. The AI proposes dates; code adds the dates the letter puts after "bis (zum)" and keeps only dates that
  // are labelled by their sentence. A date nobody can label is shown as "Check the letter" only when nothing better exists.
  const modelDates = new Set(card.deadlines.map((d) => d.date));
  const describe = (date: string): DeadlineView => {
    const sentence = firstSentenceWith(letter, dateForms(date));
    const found = label(sentence, DEADLINE_LABELS, 'Check the letter');
    const isAction = found.rule ? found.rule[2] === true : false;
    return { date, label: found.label, sentence, days: daysUntil(date, now), isAction, action: null };
  };
  const everyDate = [...new Set([...modelDates, ...datesAfterBis(letter)])];
  const described = everyDate.map(describe).filter((d) => d.sentence === null || !LETTER_DATE_LINE.test(d.sentence));
  const labelled = described.filter((d) => d.label !== 'Check the letter' && (modelDates.has(d.date) || d.isAction));
  const deadlines = (labelled.length > 0 ? labelled : described.filter((d) => modelDates.has(d.date))).toSorted((a, b) =>
    a.date.localeCompare(b.date),
  );

  // Amounts: the ones the AI listed, plus any sum named in a deadline sentence that it missed.
  // The small model sometimes lists the same sum twice; show each sum once.
  const amountValues: { value: number; fixedFrom: number | null }[] = [];
  const addAmount = (value: number, fixedFrom: number | null = null) => {
    if (!amountValues.some((v) => v.value.toFixed(2) === value.toFixed(2))) amountValues.push({ value, fixedFrom });
  };
  for (const a of card.amounts) {
    // A sum that is nowhere in the letter may be the model's misreading of "1.826,12" as 1.82612; use the letter's figure.
    const inLetter = firstSentenceWith(letter, amountForms(a.amount)) !== null;
    const repaired = inLetter ? null : repairThousands(a.amount, letter);
    if (repaired === null) addAmount(a.amount);
    else addAmount(repaired, a.amount);
  }
  for (const d of deadlines) {
    const named = moneyIn(d.sentence);
    if (named !== null) addAmount(named);
  }
  const amounts: AmountView[] = amountValues.map(({ value, fixedFrom }) => {
    const sentence = firstSentenceWith(letter, amountForms(value));
    return { amount: value, currency: 'EUR', label: label(sentence, AMOUNT_LABELS, 'Amount').label, sentence, fixedFrom };
  });

  const payable = (): number | null => {
    for (const wanted of PAYABLE) {
      const hit = amounts.find((a) => a.label === wanted);
      if (hit) return hit.amount;
    }
    return amounts.length === 1 ? amounts[0].amount : null;
  };

  const actionFor = (d: DeadlineView): string | null => {
      if (!d.isAction && d.label !== 'Check the letter') return null;
      const when = formatDate(d.date);
      const named = moneyIn(d.sentence);
      const sum = named ?? (d.label === 'Pay' || d.label === 'Re-register' ? payable() : null);
      const money = sum === null ? null : formatMoney(sum, 'EUR');
      switch (d.label) {
        case 'Pay':
          return money ? `Pay ${money} by ${when}` : `Pay by ${when}`;
        case 'Re-register':
          return money ? `Re-register by ${when} (${money} to pay)` : `Re-register by ${when}`;
        case 'Send the documents':
          return `Send the documents the letter asks for by ${when}`;
        case 'Attend':
          return `Attend on ${when}`;
        case 'Reply':
          return `Reply by ${when}`;
        default:
          return `Check the letter: deadline ${when}`;
      }
  };
  const withActions = deadlines.map((d) => ({ ...d, action: actionFor(d) }));
  const actions = withActions.flatMap((d) => (d.action === null ? [] : [d.action]));

  const kind = card.letter_kind === 'other' ? 'Letter' : card.letter_kind.charAt(0).toUpperCase() + card.letter_kind.slice(1);
  const summary = [card.sender !== '' ? `${kind} from ${card.sender}.` : `${kind}.`, actions[0] ? `${actions[0]}.` : '']
    .filter((s) => s !== '')
    .join(' ');

  return {
    kind,
    sender: card.sender,
    actions,
    deadlines: withActions,
    amounts,
    objection: firstMatchingSentence(letter, OBJECTION),
    consequence: firstMatchingSentence(letter, CONSEQUENCE),
    summary,
  };
}
