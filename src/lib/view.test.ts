import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCard } from './card';
import { buildView, datesAfterBis, hasFindings } from './view';

const samples = new URL('../../public/samples/', import.meta.url);
const letter = (file: string) => readFileSync(new URL(file, samples), 'utf8').replace(/\r\n/g, '\n');
const NOW = new Date(2026, 10, 25);

/** What the on-device model might return: only values. Code does the rest. */
const card = (kind: string, sender: string, dates: string[], amounts: number[]) =>
  parseCard(JSON.stringify({ letter_kind: kind, sender, deadlines: dates.map((date) => ({ date })), amounts: amounts.map((amount) => ({ amount })) }));

describe('buildView on the five sample letters', () => {
  it('L1 residence permit office: documents by 15 Dec, permit valid until 31 Dec is not an action', () => {
    const v = buildView(
      card('request for documents', 'Ausländerbehörde', ['2026-12-31', '2026-12-15'], []),
      letter('L1_auslaenderbehoerde.txt'),
      NOW,
    );
    expect(v.actions).toEqual(['Send the documents the letter asks for by 15 December 2026']);
    expect(v.deadlines.map((d) => [d.date, d.label, d.isAction])).toEqual([
      ['2026-12-15', 'Send the documents', true],
      ['2026-12-31', 'Valid until', false],
    ]);
    expect(v.consequence).toContain('nach Aktenlage');
    expect(v.deadlines[0].days).toBe(20);
  });

  it('L2 health insurance: finds the total even when the model listed only the monthly amount', () => {
    const v = buildView(card('official decision', 'Musterkasse', ['2026-12-10'], [135.7]), letter('L2_krankenkasse_bescheid.txt'), NOW);
    expect(v.actions).toEqual(['Pay €814.20 by 10 December 2026']);
    expect(v.amounts.map((a) => [a.amount, a.label])).toEqual([
      [135.7, 'Monthly amount'],
      [814.2, 'Total'],
    ]);
    expect(v.objection).toContain('Widerspruch');
    expect(v.consequence).toContain('Säumniszuschläge');
  });

  it('L3 broadcasting fee: drops the date of the letter that the model wrongly listed as a deadline', () => {
    const v = buildView(card('payment reminder', 'Rundfunk-Beitragsservice', ['2026-12-09', '2026-11-24'], [55.08, 8]), letter('L3_rundfunkbeitrag_erinnerung.txt'), NOW);
    expect(v.deadlines.map((d) => d.date)).toEqual(['2026-12-09']);
    expect(v.actions).toEqual(['Pay €55.08 by 9 December 2026']);
    expect(v.amounts.map((a) => a.label)).toEqual(['Open amount', 'Late surcharge']);
  });

  it('L4 university: re-register by 15 Feb and pay the semester fee', () => {
    const v = buildView(card('re-registration', 'Hochschule', ['2027-02-15'], [312.5]), letter('L4_hochschule_rueckmeldung.txt'), NOW);
    expect(v.actions).toEqual(['Re-register by 15 February 2027 (€312.50 to pay)']);
    expect(v.consequence).toContain('exmatrikuliert');
  });

  it('L5 landlord: pay the additional payment, objections within twelve months', () => {
    const v = buildView(card('cost statement', 'Hans Vermieter-Beispiel', ['2026-12-31'], [386.12]), letter('L5_vermieter_nebenkosten.txt'), NOW);
    expect(v.actions).toEqual(['Pay €386.12 by 31 December 2026']);
    expect(v.objection).toContain('zwölf Monaten');
  });
});

describe('buildView when the model picks the wrong date', () => {
  it('L2: the start of the billing period is not a deadline; the date after "bis zum" is found by code', () => {
    const v = buildView(card('cost statement', 'Musterkasse', ['2026-10-01'], []), letter('L2_krankenkasse_bescheid.txt'), NOW);
    expect(v.deadlines.map((d) => d.date)).toEqual(['2026-12-10']);
    expect(v.actions).toEqual(['Pay €814.20 by 10 December 2026']);
    expect(v.amounts.map((a) => a.amount)).toEqual([814.2]);
  });

  it('does not treat a range "vom 01.01.2025 bis 31.12.2025" as a deadline', () => {
    expect(datesAfterBis('Die Abrechnung gilt für den Zeitraum 01.01.2025 bis 31.12.2025. Bitte zahlen Sie bis zum 15.01.2026.')).toEqual([
      '2026-01-15',
    ]);
  });

  it('reads a written-out date after "bis spätestens"', () => {
    expect(datesAfterBis('Bitte melden Sie sich bis spätestens 5. Januar 2027 bei uns.')).toEqual(['2027-01-05']);
  });
});

describe('buildView safety', () => {
  const text = 'Bitte überweisen Sie bis zum 09.12.2026 den Betrag.';

  it('prefers the date the letter itself puts after "bis zum" over a different date from the model', () => {
    const v = buildView(card('payment request', '', ['2026-12-10'], []), text, NOW);
    expect(v.deadlines.map((d) => d.date)).toEqual(['2026-12-09']);
  });

  it('flags a date that is nowhere in the letter instead of trusting the model', () => {
    const v = buildView(card('payment request', '', ['2026-12-10'], [99]), 'Bitte überweisen Sie den Betrag.', NOW);
    expect(v.deadlines[0].sentence).toBeNull();
    expect(v.deadlines[0].label).toBe('Check the letter');
    expect(v.amounts[0].sentence).toBeNull();
    expect(v.actions).toEqual(['Check the letter: deadline 10 December 2026']);
  });

  it('builds a short English summary', () => {
    const v = buildView(card('payment request', 'Musterkasse', ['2026-12-09'], []), text, NOW);
    expect(v.summary).toBe('Payment request from Musterkasse. Pay by 9 December 2026.');
  });
});

describe('buildView with a sloppy model answer', () => {
  const text = 'Bitte überweisen Sie 814,20 EUR bis zum 09.12.2026 auf das Konto.';

  it('shows a sum once even when the model lists it twice', () => {
    const v = buildView(card('payment request', '', ['2026-12-09'], [814.2, 814.2, 814.20]), text, NOW);
    expect(v.amounts.map((a) => a.amount)).toEqual([814.2]);
  });

  it('does not add the sum from the deadline sentence again when the model already has it', () => {
    const v = buildView(card('payment request', '', ['2026-12-09'], [814.2]), text, NOW);
    expect(v.amounts).toHaveLength(1);
  });

  it('says there are no findings when the model found nothing usable', () => {
    const empty = buildView(card('other', '', [], []), 'Das ist kein Brief mit einer Frist.', NOW);
    expect(hasFindings(empty)).toBe(false);
    expect(hasFindings(buildView(card('payment request', '', ['2026-12-09'], []), text, NOW))).toBe(true);
  });
});
