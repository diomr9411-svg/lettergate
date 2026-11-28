import { describe, expect, it } from 'vitest';
import { amountForms, dateForms, daysUntil, firstSentenceWith, isUsableCard, parseAmount, parseCard, repairThousands, sentences, toIsoDate } from './card';
import { formatDate, formatDays, formatMoney } from './format';
import { parseDeep, parseFound } from './prompts';

const sampleJson = JSON.stringify({
  letter_kind: 'payment reminder',
  sender: 'Beitragsservice',
  deadlines: [{ date: '09.12.2026' }],
  amounts: [{ amount: '55.08' }],
});

const sender = (s: string) => parseCard(JSON.stringify({ letter_kind: 'other', sender: s, deadlines: [], amounts: [] })).sender;

describe('parseCard', () => {
  it('reads a normal answer and fixes dates and amounts', () => {
    const card = parseCard(sampleJson);
    expect(card.letter_kind).toBe('payment reminder');
    expect(card.deadlines).toEqual([{ date: '2026-12-09' }]);
    expect(card.amounts).toEqual([{ amount: 55.08, currency: 'EUR' }]);
  });

  it('keeps only the organisation when the model returns the whole letterhead as sender', () => {
    expect(sender('Kreisverwaltung Musterkreis\nAusländerbehörde\nBeispielplatz 1\n99999 Musterstadt')).toBe('Kreisverwaltung Musterkreis');
    expect(sender('Kreisverwaltung Musterkreis Ausländerbehörde Beispielplatz 1 99999 Musterstadt')).toBe('Kreisverwaltung Musterkreis Ausländerbehörde');
    expect(sender('Beitragsservice')).toBe('Beitragsservice');
    expect(sender('Hauptstraße 5 Beitragsservice')).toBe(''); // a letterhead that starts with the street: better no sender than a wrong one
    expect(sender('')).toBe('');
  });

  it('maps an unknown kind to "other" and drops bad dates and amounts', () => {
    const card = parseCard(
      JSON.stringify({ letter_kind: 'love letter', deadlines: [{ date: 'soon' }, { date: '2026-12-01' }], amounts: [{ amount: 'abc' }, { amount: -5 }, { amount: 0 }] }),
    );
    expect(card.letter_kind).toBe('other');
    expect(card.deadlines).toEqual([{ date: '2026-12-01' }]);
    expect(card.amounts).toEqual([]);
  });

  it('gives a plain error for text that is not JSON', () => {
    expect(() => parseCard('Sorry, I cannot')).toThrow('not valid JSON');
    expect(() => parseCard('[1,2]')).toThrow('wrong shape');
  });

  it('knows when a card is empty', () => {
    expect(isUsableCard(parseCard('{}'))).toBe(false);
    expect(isUsableCard(parseCard(sampleJson))).toBe(true);
  });
});

describe('dates', () => {
  it('converts German dates to ISO and leaves ISO alone', () => {
    expect(toIsoDate('9.12.2026')).toBe('2026-12-09');
    expect(toIsoDate('2026-12-09')).toBe('2026-12-09');
    expect(toIsoDate('next week')).toBe('next week');
  });

  it('counts days between two calendar dates', () => {
    const now = new Date(2026, 10, 29, 23, 30);
    expect(daysUntil('2026-12-09', now)).toBe(10);
    expect(daysUntil('2026-11-29', now)).toBe(0);
    expect(daysUntil('2026-11-28', now)).toBe(-1);
    expect(daysUntil('soon', now)).toBeNull();
  });
});

describe('finding the supporting sentence by code', () => {
  const letter =
    'Bitte überweisen Sie den Betrag bis zum 09.12.2026. Offen ist ein Betrag von 1.826,12 EUR.\nAm 5. Januar 2027 endet die Frist.';

  it('finds the sentence for a numeric date, a written-out date and an amount', () => {
    expect(firstSentenceWith(letter, dateForms('2026-12-09'))).toBe('Bitte überweisen Sie den Betrag bis zum 09.12.2026.');
    expect(firstSentenceWith(letter, dateForms('2027-01-05'))).toBe('Am 5. Januar 2027 endet die Frist.');
    expect(firstSentenceWith(letter, amountForms(1826.12))).toBe('Offen ist ein Betrag von 1.826,12 EUR.');
  });

  it('returns null for a date or amount that is nowhere in the letter', () => {
    expect(firstSentenceWith(letter, dateForms('2026-12-10'))).toBeNull();
    expect(firstSentenceWith(letter, amountForms(500))).toBeNull();
  });

  it('does not mistake 26,12 for part of 1.826,12', () => {
    expect(firstSentenceWith(letter, amountForms(26.12))).toBeNull();
  });

  it('keeps a date such as 15.12.2026 in one sentence', () => {
    expect(sentences('Bis 15.12.2026 abgeben. Danke.')).toEqual(['Bis 15.12.2026 abgeben.', 'Danke.']);
  });
});

describe('format', () => {
  it('formats dates, money and day counts in one style', () => {
    expect(formatDate('2026-12-09')).toBe('9 December 2026');
    expect(formatMoney(814.2, 'EUR')).toContain('814.20');
    expect(formatMoney(1, 'NOT-A-CODE')).toBe('1.00 NOT-A-CODE');
    expect(formatDays(0)).toBe('today');
    expect(formatDays(1)).toBe('tomorrow');
    expect(formatDays(10)).toBe('in 10 days');
    expect(formatDays(-3)).toBe('3 days ago');
    expect(formatDays(null)).toBe('');
  });
});

describe('model answers', () => {
  it('reads the deeper-help answer and ignores empty list items', () => {
    const deep = parseDeep(
      JSON.stringify({ explanation_en: ' Pay by the date. ', checklist: ['Pay', '', 5], reply_de: 'Sehr geehrte Damen und Herren', reply_en: 'Dear Sir or Madam', caveats: [] }),
    );
    expect(deep.explanation_en).toBe('Pay by the date.');
    expect(deep.checklist).toEqual(['Pay']);
  });

  it('keeps only names that really appear in the letter', () => {
    const letter = 'Frau Meier wohnt in der Hauptstrasse 5.';
    expect(parseFound(JSON.stringify({ persons: ['Meier', 'Schmidt', 'ab'] }), letter)).toEqual({ persons: ['Meier'] });
    expect(parseFound('not json', letter)).toEqual({ persons: [] });
  });
});

describe('parseAmount and repairThousands', () => {
  it('reads German-written sums the German way', () => {
    expect(parseAmount('1.826,12')).toBe(1826.12);
    expect(parseAmount('814,20 EUR')).toBe(814.2);
    expect(parseAmount('€ 55,08')).toBe(55.08);
    expect(parseAmount('1.440')).toBe(1440);
    expect(parseAmount(386.12)).toBe(386.12);
    expect(parseAmount('abc')).toBeNaN();
  });

  it('keeps a sum the model wrote as German text instead of dropping it', () => {
    const card = parseCard(JSON.stringify({ letter_kind: 'cost statement', sender: 'X', deadlines: [], amounts: [{ amount: '1.826,12' }] }));
    expect(card.amounts.map((a) => a.amount)).toEqual([1826.12]);
  });

  it('turns the model\'s 1.82612 back into the letter\'s 1.826,12, but only if the letter has that sum', () => {
    const letter = 'Tatsächliche Kosten: 1.826,12 EUR. Vorauszahlungen: 1.440,00 EUR.';
    expect(repairThousands(1.82612, letter)).toBe(1826.12);
    expect(repairThousands(1.44, letter)).toBe(1440);
    expect(repairThousands(2.5, letter)).toBeNull();
    expect(repairThousands(1.82612, 'Kein Betrag in diesem Text.')).toBeNull();
  });
});
