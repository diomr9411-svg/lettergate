import { describe, expect, it } from 'vitest';
import { summarize, type LedgerEntry } from './ledger';
import { maskLetter } from './mask';
import { RouterError, toRouterError } from './router';

const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  id: 1,
  step: 'x',
  where: 'rules',
  charsSent: 0,
  itemsBlocked: 0,
  ms: 1,
  ...over,
});

describe('summarize', () => {
  it('counts local and cloud steps and the characters that left', () => {
    const s = summarize([
      entry({ id: 1, where: 'rules', itemsBlocked: 9 }),
      entry({ id: 2, where: 'on_device' }),
      entry({ id: 3, where: 'in_cloud', charsSent: 1020 }),
    ]);
    expect(s).toMatchObject({ steps: 3, local: 2, cloud: 1, charsSent: 1020, itemsBlocked: 9 });
    expect(s.localShare).toBeCloseTo(2 / 3);
  });

  it('handles an empty ledger', () => {
    expect(summarize([])).toMatchObject({ steps: 0, localShare: 0 });
  });
});

describe('maskLetter', () => {
  it('returns text that is already masked', () => {
    const r = maskLetter('Konto DE89 3704 0044 0532 0130 00');
    expect(r.masked).toBe('Konto [IBAN_1]');
    expect(r.items).toHaveLength(1);
  });
});

describe('toRouterError', () => {
  it('maps quota, App Check and bad-answer messages to codes', () => {
    expect(toRouterError(new Error('429 Resource has been exhausted')).code).toBe('quota');
    expect(toRouterError(new Error('Firebase App Check token is invalid')).code).toBe('app-check');
    expect(toRouterError(new Error('The model answer was not valid JSON.')).code).toBe('bad-answer');
    expect(toRouterError(new Error('something else')).code).toBe('cloud-failed');
  });

  it('keeps an existing RouterError', () => {
    const err = new RouterError('offline', 'You are offline.');
    expect(toRouterError(err)).toBe(err);
  });
});
