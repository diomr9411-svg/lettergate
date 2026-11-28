/**
 * Deterministic masking of personal data in German official letters.
 *
 * Runs only on the device. Nothing in this file calls a model or the network.
 * Idea: find "secret" strings (rules + keywords + the address block), then mask
 * every whole-word occurrence of each secret, so one found value is hidden everywhere.
 * Over-masking is acceptable; leaking is not.
 *
 * Line endings are normalised to "\n".
 */

export type ItemKind = 'IBAN' | 'EMAIL' | 'PHONE' | 'ID' | 'DOB' | 'PERSON' | 'ADDRESS';

export interface MaskedItem {
  /** What the cloud sees, for example [PERSON_1]. */
  placeholder: string;
  /** The real value. Stays on the device. */
  original: string;
  kind: ItemKind;
}

export interface RedactionResult {
  masked: string;
  items: MaskedItem[];
  charsOriginal: number;
  charsMasked: number;
}

/** Extra secrets from another source: the on-device model or a click by the user. */
export interface ExtraSecrets {
  persons?: string[];
  addresses?: string[];
  other?: string[];
}

const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])';
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])';

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordRe(term: string, flags = 'u'): RegExp {
  return new RegExp(NOT_WORD_BEFORE + escapeRe(term) + NOT_WORD_AFTER, flags);
}

/** True if `term` appears in `text` as a whole word (letters and digits around it do not count). */
export function containsWord(text: string, term: string): boolean {
  return wordRe(term).test(text);
}

// ---------- detectors ----------

const IBAN_RE = new RegExp(
  `${NOT_WORD_BEFORE}[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?${NOT_WORD_AFTER}`,
  'gu',
);
const EMAIL_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
const PHONE_RE = /(?<![\d.,/-])(?:\+49|0049|0)[ -]?\(?\d{2,5}\)?[ /-]?\d{3,9}(?:[ -]?\d{2,4})?(?!\d)/g;

const ID_KEYWORDS = [
  'Aktenzeichen',
  'Geschäftszeichen',
  'Gesch\\.-Z\\.',
  'Az\\.',
  'Kundennummer',
  'Kunden-Nr\\.',
  'Beitragsnummer',
  'Vertragsnummer',
  'Mitgliedsnummer',
  'Versichertennummer',
  'Versicherungsnummer',
  'Rentenversicherungsnummer',
  'AZR-Nummer',
  'AZR-Nr\\.',
  'Matrikelnummer',
  'Matrikel-Nr\\.',
  'Steuer-ID',
  'Steueridentifikationsnummer',
  'Identifikationsnummer',
  'Steuernummer',
  'Referenznummer',
  'Rechnungsnummer',
  'Mandatsreferenz',
  'Kontonummer',
  'BAföG-Nummer',
];
const KEYWORD_RE = new RegExp(
  `${NOT_WORD_BEFORE}(?:${ID_KEYWORDS.join('|')})[ \\t]*:?[ \\t]*([^\\n]{3,60})`,
  'giu',
);
/** After a keyword: take tokens that contain a digit, separated by single spaces. */
const ID_TAIL_RE = /^((?:[A-Za-z0-9./-]*\d[A-Za-z0-9./-]*)(?: [A-Za-z0-9./-]*\d[A-Za-z0-9./-]*)*)/;

const DOB_RE = /(?:geboren am|geb\.|Geburtsdatum)[ \t]*:?[ \t]*(\d{1,2}\.\d{1,2}\.\d{2,4})/giu;
const INSURANCE_RE = /(?<![\p{L}\p{N}])[A-Z]\d{9}(?!\d)/gu;
const LONG_ID_RE = /(?<!\d)\d{2} ?\d{3} ?\d{3} ?\d{3}(?!\d)/g;

const STREET_RE =
  /(?<![\p{L}])\p{Lu}[\p{L}.-]*(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer|markt|hof|pfad) +\d{1,4}(?: ?[a-zA-Z])?(?![\p{L}\p{N}])/gu;
const UNIT_RE = /(?<![\p{L}])(?:Zimmer|Apartment|Wohnung) +\d{1,4}[a-zA-Z]?(?![\p{L}\p{N}])/gu;
const POSTCODE_CITY_RE = /(?<![\p{N}])\d{5} +\p{Lu}[\p{L}-]+/gu;
const SALUTATION_RE =
  /(?<![\p{L}])(?:Herrn?|Frau) +(?:(?:Dr|Prof)\.[ ]*)*(\p{Lu}[\p{L}-]+(?: +\p{Lu}[\p{L}-]+)?)/gu;
const BLOCK_START_RE = /^[ \t]*(?:Herrn?|Frau|Familie)\s*$/;

const NOT_A_NAME = new Set(['Herr', 'Herrn', 'Frau', 'Familie', 'Dr', 'Prof']);

type Secrets = Map<string, ItemKind>;

function add(secrets: Secrets, value: string, kind: ItemKind): void {
  const v = value.trim().replace(/[.,;:]+$/, '');
  if (v.length < 3 || secrets.has(v)) return;
  secrets.set(v, kind);
}

function addPerson(secrets: Secrets, full: string): void {
  add(secrets, full, 'PERSON');
  for (const token of full.split(/\s+/)) {
    const t = token.replace(/[.,;:]+$/, '');
    if (t.length >= 3 && /^\p{Lu}/u.test(t) && !NOT_A_NAME.has(t)) add(secrets, t, 'PERSON');
  }
}

function collect(text: string, extra: ExtraSecrets): Secrets {
  const secrets: Secrets = new Map();

  for (const m of text.matchAll(IBAN_RE)) add(secrets, m[0], 'IBAN');
  for (const m of text.matchAll(EMAIL_RE)) add(secrets, m[0], 'EMAIL');
  for (const m of text.matchAll(PHONE_RE)) add(secrets, m[0], 'PHONE');

  for (const m of text.matchAll(KEYWORD_RE)) {
    const tail = ID_TAIL_RE.exec(m[1]);
    if (tail && tail[1].replace(/[.,;:]+$/, '').length >= 4) add(secrets, tail[1], 'ID');
  }
  for (const m of text.matchAll(DOB_RE)) add(secrets, m[1], 'DOB');
  for (const m of text.matchAll(INSURANCE_RE)) add(secrets, m[0], 'ID');
  for (const m of text.matchAll(LONG_ID_RE)) add(secrets, m[0], 'ID');

  // Recipient block: a line "Herr" / "Frau", then name, street, postcode and city.
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!BLOCK_START_RE.test(lines[i])) continue;
    const block: string[] = [];
    for (let j = i + 1; j < lines.length && block.length < 4; j++) {
      const line = lines[j].trim();
      if (!line) break;
      block.push(line);
    }
    if (block.length > 0) addPerson(secrets, block[0]);
    for (const line of block.slice(1)) add(secrets, line, 'ADDRESS');
  }

  for (const m of text.matchAll(STREET_RE)) add(secrets, m[0], 'ADDRESS');
  for (const m of text.matchAll(UNIT_RE)) add(secrets, m[0], 'ADDRESS');
  for (const m of text.matchAll(POSTCODE_CITY_RE)) add(secrets, m[0], 'ADDRESS');
  for (const m of text.matchAll(SALUTATION_RE)) addPerson(secrets, m[1]);

  for (const p of extra.persons ?? []) addPerson(secrets, p);
  for (const a of extra.addresses ?? []) add(secrets, a, 'ADDRESS');
  for (const o of extra.other ?? []) add(secrets, o, 'ID');

  return secrets;
}

// ---------- public API ----------

/**
 * Private-use characters (U+E000 to U+F8FF) are what Word and PDF copies use for bullets, and what icon fonts use.
 * Phase 1 below borrows that range for its own markers, so a pasted one would be taken for a marker and crash the
 * page. They carry no meaning in a letter, so each becomes a space (the length stays the same).
 */
const PRIVATE_USE = /[-]/gu;

export function redact(input: string, extra: ExtraSecrets = {}): RedactionResult {
  const text = input.replace(/\r\n/g, '\n').replace(PRIVATE_USE, ' ');
  const secrets = collect(text, extra);

  // Longest first, so "Ananya Rao-Beispiel" is replaced before "Ananya".
  // Phase 1 swaps each secret for one private-use character (no letters, no digits),
  // so later secrets can never match inside an earlier replacement.
  const order = [...secrets.entries()].toSorted((a, b) => b[0].length - a[0].length);
  let masked = text;
  order.forEach(([secret], idx) => {
    masked = masked.replace(wordRe(secret, 'gu'), String.fromCharCode(0xe100 + idx));
  });

  // Phase 2 numbers the placeholders in the order they appear in the text.
  const placeholderByIndex = new Map<number, string>();
  const counters: Partial<Record<ItemKind, number>> = {};
  const items: MaskedItem[] = [];
  masked = masked.replace(/[-]/g, (ch) => {
    const idx = ch.charCodeAt(0) - 0xe100;
    let placeholder = placeholderByIndex.get(idx);
    if (!placeholder) {
      const [original, kind] = order[idx];
      const n = (counters[kind] = (counters[kind] ?? 0) + 1);
      placeholder = `[${kind}_${n}]`;
      placeholderByIndex.set(idx, placeholder);
      items.push({ placeholder, original, kind });
    }
    return placeholder;
  });

  return { masked, items, charsOriginal: text.length, charsMasked: masked.length };
}

/** Put the real values back. Used on the device for the cloud answer. */
export function restore(text: string, items: MaskedItem[]): string {
  let out = text;
  for (const item of items) out = out.split(item.placeholder).join(item.original);
  return out;
}
