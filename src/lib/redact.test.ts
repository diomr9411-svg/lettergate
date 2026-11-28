import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { containsWord, redact, restore } from './redact';

type MustMaskKind = 'structured' | 'own_person' | 'own_address' | 'third_party';
interface GoldLetter {
  file: string;
  deadlines: { date: string }[];
  amounts: { amount: number }[];
  must_mask: { text: string; kind: MustMaskKind }[];
}

const samples = new URL('../../public/samples/', import.meta.url);
const gold = JSON.parse(readFileSync(new URL('gold.json', samples), 'utf8')) as { letters: GoldLetter[] };
const read = (file: string) => readFileSync(new URL(file, samples), 'utf8').replace(/\r\n/g, '\n');
const germanDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
};
const germanAmount = (n: number) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

describe('redact on the synthetic letters', () => {
  for (const g of gold.letters) {
    describe(g.file, () => {
      const text = read(g.file);
      const r = redact(text);

      it('hides all structured identifiers and the reader own name and address', () => {
        const leaks = g.must_mask
          .filter((m) => m.kind !== 'third_party' && containsWord(r.masked, m.text))
          .map((m) => m.text);
        expect(leaks).toEqual([]);
      });

      it('keeps deadlines and amounts readable', () => {
        for (const d of g.deadlines) expect(r.masked).toContain(germanDate(d.date));
        for (const a of g.amounts) expect(r.masked).toContain(germanAmount(a.amount));
      });

      it('restores the original text exactly', () => {
        expect(restore(r.masked, r.items)).toBe(text);
      });

      it('reports third-party names (rules alone are not expected to find them)', () => {
        const third = g.must_mask.filter((m) => m.kind === 'third_party');
        if (third.length === 0) return;
        const hidden = third.filter((m) => !containsWord(r.masked, m.text)).length;
        console.info(`${g.file}: third-party names hidden by rules ${hidden}/${third.length}`);
      });
    });
  }
});

describe('single rules', () => {
  it('hides a tax ID after its keyword', () => {
    const r = redact('Ihre Steuer-ID: 12 345 678 901 bitte angeben.');
    expect(r.masked).not.toContain('12 345 678 901');
    expect(r.items[0].kind).toBe('ID');
  });

  it('hides a bare 11-digit number', () => {
    expect(redact('Nummer 12345678901 gilt').masked).not.toContain('12345678901');
  });

  it('hides an international phone number', () => {
    expect(redact('Rufen Sie +49 151 2345678 an.').masked).not.toContain('2345678');
  });

  it('hides a date of birth but keeps the words around it', () => {
    const r = redact('Der Antragsteller, geboren am 03.04.1999, wohnt hier.');
    expect(r.masked).not.toContain('03.04.1999');
    expect(r.masked).toContain('geboren am');
  });

  it('does not touch deadlines and amounts', () => {
    const s = 'Bitte zahlen Sie bis zum 15.12.2026 den Betrag von 1.826,12 EUR.';
    expect(redact(s).masked).toBe(s);
  });

  it('uses one placeholder for the same value', () => {
    const iban = 'DE89 3704 0044 0532 0130 00';
    const r = redact(`Konto ${iban} und nochmals ${iban}.`);
    expect(r.items.filter((i) => i.kind === 'IBAN')).toHaveLength(1);
    expect(r.masked).toBe('Konto [IBAN_1] und nochmals [IBAN_1].');
  });

  it('masks extra persons given by the on-device model or the user', () => {
    const r = redact('Hans Vermieter-Beispiel schreibt Ihnen.', { persons: ['Hans Vermieter-Beispiel'] });
    expect(r.masked).toBe('[PERSON_1] schreibt Ihnen.');
    expect(restore(r.masked, r.items)).toBe('Hans Vermieter-Beispiel schreibt Ihnen.');
  });

  it('numbers placeholders in order of appearance', () => {
    const r = redact('Mail a@example.org und b@example.org.');
    expect(r.masked).toBe('Mail [EMAIL_1] und [EMAIL_2].');
  });
});

describe('text copied from Word or a PDF', () => {
  it('does not crash on private-use characters such as the bullet U+F0B7 (they used to be mistaken for internal markers)', () => {
    const text = 'Bitte bringen Sie mit:\n\u{F0B7} Pass\n\u{F0B7} Foto\n\u{E150} Herr Max Mustermann, Beispielweg 7';
    const out = redact(text);
    expect(out.masked).not.toMatch(/[-]/u);
    expect(out.masked).toContain('Pass');
    expect(out.items.map((i) => i.original)).toContain('Beispielweg 7');
    expect(out.charsOriginal).toBe(text.length);
  });

  it('still masks a hyphenated name as one name', () => {
    const out = redact('Frau Ananya Rao-Beispiel\nBeispielweg 7\n32657 Lemgo\n\nSehr geehrte Frau Rao-Beispiel,');
    expect(out.masked).not.toContain('Rao-Beispiel');
    expect(out.masked).not.toContain('Rao');
  });
});
