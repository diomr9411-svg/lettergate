/**
 * Prompts and schemas for the model steps.
 * Reading the letter runs on the device first (raw text, device only) or in the cloud on masked text (after a click).
 * Deeper help runs in the cloud, after a click, on masked text.
 *
 * The reading prompt is deliberately small: the model only lists values. Wording and proof are built by code (view.ts).
 */
import { CARD_SCHEMA, type JsonSchema } from './card';

const READ_RULES =
  'You read German official letters. Answer ONLY with JSON that matches the schema. Use only facts written in the letter. ' +
  '"letter_kind" is the kind of letter. "sender" is the name of the organisation that wrote it, as written. ' +
  '"deadlines" are the dates by which the reader must do something or after which something happens, written YYYY-MM-DD; ' +
  'never the date the letter was written. ' +
  '"amounts" are the sums of money the reader has to pay or receive, as numbers with a dot as decimal point and no thousands separator. ' +
  'Use an empty list when there is none. ';

/** Cloud reading of a MASKED letter. */
export const SYSTEM_EXTRACT =
  READ_RULES + 'Placeholders such as [PERSON_1] stand for hidden personal data; copy them exactly if you need them.';

export const extractPrompt = (letter: string) => `Letter:\n<<<\n${letter}\n>>>`;

/**
 * On-device reading of the RAW letter (it never leaves the device, see router.readOnDevice).
 * Same card as above, plus the person names the rules cannot know, so they can be hidden before any cloud call.
 */
export const SYSTEM_READ =
  READ_RULES + '"persons" are all person names in the letter (first and last names, also of staff), exactly as written. Do not invent any.';

export const READ_SCHEMA: JsonSchema = {
  ...CARD_SCHEMA,
  properties: {
    ...(CARD_SCHEMA.properties as Record<string, unknown>),
    persons: { type: 'array', items: { type: 'string' } },
  },
  required: [...(CARD_SCHEMA.required as string[]), 'persons'],
};

const strList = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()) : [];

/** Person names from the on-device read. Only strings that really appear in the letter are kept. */
export function parseFound(rawAnswer: string, letter: string): { persons: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(rawAnswer);
  } catch {
    return { persons: [] };
  }
  const d = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  return { persons: strList(d.persons).filter((s) => s.length >= 3 && s.length <= 80 && letter.includes(s)) };
}

// ---------- deeper help (cloud, masked text, after a click) ----------

export type DeepTask = 'explain' | 'reply_more_time';

export const DEEP_TASKS: Record<DeepTask, { label: string; question: string }> = {
  explain: {
    label: 'Explain this letter and what I should do',
    question: 'Explain this letter step by step and tell me what I have to do, in what order.',
  },
  reply_more_time: {
    label: 'Draft a polite reply asking for more time',
    question: 'Write a short, polite reply asking the sender for more time. Do not invent reasons.',
  },
};

export const SYSTEM_DEEP =
  'You help an international student in Germany understand a German official letter. ' +
  'Personal data in the letter was replaced by placeholders such as [PERSON_1], [ADDRESS_1] or [IBAN_1]. ' +
  'Never guess or invent the hidden values, and keep every placeholder exactly as written. ' +
  'Explain only what the letter says. Do not give legal advice and do not work out legal deadlines yourself; ' +
  "if something depends on the law or on the student's situation, say to check with the sender or a counselling service " +
  '(for example the international office of the university). Write in simple English with short sentences. ' +
  'The German reply must be polite and formal (Sie), short, and use the placeholders where names or numbers are needed. ' +
  'Answer ONLY with JSON that matches the schema.';

export const deepPrompt = (maskedLetter: string, task: DeepTask) =>
  `Letter:\n<<<\n${maskedLetter}\n>>>\n\nTask: ${DEEP_TASKS[task].question}`;

export interface DeepAnswer {
  explanation_en: string;
  checklist: string[];
  reply_de: string;
  reply_en: string;
  caveats: string[];
}

export const DEEP_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    explanation_en: { type: 'string' },
    checklist: { type: 'array', items: { type: 'string' } },
    reply_de: { type: 'string' },
    reply_en: { type: 'string' },
    caveats: { type: 'array', items: { type: 'string' } },
  },
  required: ['explanation_en', 'checklist', 'reply_de', 'reply_en', 'caveats'],
};

const asText = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');

export function parseDeep(raw: string): DeepAnswer {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('The model answer was not valid JSON.');
  }
  if (typeof data !== 'object' || data === null) throw new Error('The model answer had the wrong shape.');
  const d = data as Record<string, unknown>;
  return {
    explanation_en: asText(d.explanation_en),
    checklist: strList(d.checklist),
    reply_de: asText(d.reply_de),
    reply_en: asText(d.reply_en),
    caveats: strList(d.caveats),
  };
}
