import { describe, expect, it } from 'vitest';
import { buildIcs, foldLine } from './ics';

const NOW = new Date(Date.UTC(2026, 10, 27, 6, 0, 0));

describe('buildIcs', () => {
  const ics = buildIcs(
    [{ uid: 'pay', date: '2026-12-31', title: 'Pay 386.12 EUR, Hans; Vermieter', description: 'Check the letter.\nSecond line' }],
    NOW,
  );

  it('makes a valid all-day event with a reminder', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('DTSTAMP:20261127T060000Z');
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('escapes commas, semicolons and new lines', () => {
    expect(ics).toContain('SUMMARY:Pay 386.12 EUR\\, Hans\\; Vermieter');
    expect(ics).toContain('DESCRIPTION:Check the letter.\\nSecond line');
  });

  it('uses CRLF line endings only', () => {
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('folds long lines at 75 characters', () => {
    const folded = foldLine(`SUMMARY:${'x'.repeat(200)}`);
    for (const line of folded.split('\r\n')) expect(line.length).toBeLessThanOrEqual(76);
    expect(folded.replace(/\r\n /g, '')).toBe(`SUMMARY:${'x'.repeat(200)}`);
  });
});
