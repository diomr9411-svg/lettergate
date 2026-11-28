/**
 * Recorded examples: for each fictional sample letter, the answer the on-device model really gave on the author's
 * laptop (saved from /eval.html). They let someone whose browser has no on-device model (or who does not want to
 * download a few GB) see the rest of the app work. Only the model call is replaced by the recording: the masking,
 * the proof sentences, the English wording and the deadline checks all run for real on the sample text.
 *
 * It is never used for a letter the reader pasted: the text must be exactly one of the samples.
 */
import { parseCard } from './card';
import { parseFound } from './prompts';
import type { OnDeviceRead, StepOutcome } from './router';

export interface Recording {
  /** Day of the recording, YYYY-MM-DD, for every letter that does not carry its own day. */
  recordedOn: string;
  /** What it was recorded with, in plain words. */
  setup: string;
  /** `recordedOn` on a letter is its own day: letters whose text changed later were recorded again on a later day. */
  letters: Record<string, { rawAnswer: string; seconds: number; recordedOn?: string }>;
}

/** Turns the saved answer for `file` into the same outcome a live on-device read gives. Null if there is none. */
export function fromRecording(recording: Recording, file: string, letter: string): StepOutcome<OnDeviceRead> | null {
  const entry = recording.letters[file];
  if (!entry) return null;
  const { persons } = parseFound(entry.rawAnswer, letter);
  return {
    value: { card: parseCard(entry.rawAnswer), persons, rawAnswer: entry.rawAnswer },
    where: 'recorded',
    mode: `recorded on ${entry.recordedOn ?? recording.recordedOn}`,
    ms: entry.seconds * 1000,
  };
}

let cached: Promise<Recording> | null = null;

export function loadRecording(): Promise<Recording> {
  cached ??= fetch(`${import.meta.env.BASE_URL}samples/recorded.json`).then((response) => {
    if (!response.ok) throw new Error(`Could not load the recorded examples (${response.status}).`);
    return response.json() as Promise<Recording>;
  });
  // A failed load must not be remembered, or "try again" would never work.
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
