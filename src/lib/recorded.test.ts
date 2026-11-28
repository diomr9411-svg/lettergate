import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { maskLetter } from './mask';
import { fromRecording, type Recording } from './recorded';
import { containsWord } from './redact';
import { buildView } from './view';

const samples = new URL('../../public/samples/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, samples), 'utf8').replace(/\r\n/g, '\n');
const recording = JSON.parse(read('recorded.json')) as Recording;
const gold = JSON.parse(read('gold.json')) as {
  letters: {
    file: string;
    deadlines: { date: string }[];
    amounts: { amount: number }[];
    must_mask: { text: string; kind: string }[];
  }[];
};
const NOW = new Date(2026, 10, 28);

describe('recorded examples (real on-device answers, replayed through the real pipeline)', () => {
  it('has an answer for every sample letter, and says it is a recording', () => {
    for (const g of gold.letters) {
      const out = fromRecording(recording, g.file, read(g.file));
      expect(out, g.file).not.toBeNull();
      expect(out?.where).toBe('recorded');
      expect(out?.mode).toContain('recorded on');
    }
  });

  it.each(gold.letters.map((g) => [g.file, g] as const))('%s: the same checks as the live eval pass on the recorded answer', (file, g) => {
    const letter = read(file);
    const out = fromRecording(recording, file, letter);
    if (out === null) throw new Error('no recording');
    const view = buildView(out.value.card, letter, NOW);

    // every gold deadline is shown, and every shown date and amount is backed by a sentence of the letter
    for (const d of g.deadlines) expect(view.deadlines.map((x) => x.date)).toContain(d.date);
    for (const d of view.deadlines) expect(d.sentence, `date ${d.date}`).not.toBeNull();
    for (const a of view.amounts) expect(a.sentence, `amount ${a.amount}`).not.toBeNull();
    // the main amount is shown
    if (g.amounts[0]) expect(view.amounts.map((a) => a.amount)).toContain(g.amounts[0].amount);

    // the reader's own data is hidden in what would be sent; names of other people too
    const masked = maskLetter(letter, { persons: out.value.persons });
    for (const m of g.must_mask) expect(containsWord(masked.masked, m.text), m.text).toBe(false);
  });

  it('L5: the code corrects the thousands-separator slip in the recorded answer, and says so', () => {
    const letter = read('L5_vermieter_nebenkosten.txt');
    const out = fromRecording(recording, 'L5_vermieter_nebenkosten.txt', letter);
    if (out === null) throw new Error('no recording');
    // what the model really wrote: 1.826,12 as 1.82612 and 1.440,00 as 1.44
    expect(out.value.card.amounts.map((a) => a.amount)).toEqual([1.82612, 1.44, 386.12]);
    const view = buildView(out.value.card, letter, NOW);
    expect(view.amounts.map((a) => [a.amount, a.fixedFrom])).toEqual([
      [1826.12, 1.82612],
      [1440, 1.44],
      [386.12, null],
    ]);
    expect(view.actions).toEqual(['Pay €386.12 by 31 December 2026']);
  });

  it('a letter recorded on a later day says its own day, the others say the day of the file', () => {
    const answer = JSON.stringify({ letter_kind: 'payment request', sender: 'X', deadlines: [{ date: '2027-01-12' }], amounts: [], persons: [] });
    const mixed: Recording = {
      recordedOn: '2026-11-28',
      setup: 'test',
      letters: { 'old.txt': { rawAnswer: answer, seconds: 1 }, 'new.txt': { rawAnswer: answer, seconds: 2, recordedOn: '2026-11-29' } },
    };
    expect(fromRecording(mixed, 'old.txt', 'Hallo')?.mode).toBe('recorded on 2026-11-28');
    expect(fromRecording(mixed, 'new.txt', 'Hallo')?.mode).toBe('recorded on 2026-11-29');
  });

  it('returns null for a letter that has no recording', () => {
    expect(fromRecording(recording, 'my-own-letter.txt', 'Hallo')).toBeNull();
  });
});
