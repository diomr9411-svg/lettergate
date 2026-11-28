import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Fake = {
  availability: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
};

const prompt = vi.fn();
const destroy = vi.fn();
let fake: Fake;

/** A fresh copy of the router per test, because the warm-up runs at most once per page. */
async function freshRouter() {
  vi.resetModules();
  return import('./router');
}

beforeEach(() => {
  prompt.mockReset().mockResolvedValue('OK');
  destroy.mockReset();
  fake = {
    availability: vi.fn().mockResolvedValue('available'),
    create: vi.fn().mockResolvedValue({ prompt, destroy }),
  };
  (globalThis as unknown as { LanguageModel?: Fake }).LanguageModel = fake;
});

afterEach(() => {
  delete (globalThis as unknown as { LanguageModel?: Fake }).LanguageModel;
});

describe('prewarmOnDevice', () => {
  it('loads the model with a one-word prompt that contains no letter text, then frees the session', async () => {
    const { prewarmOnDevice } = await freshRouter();
    await prewarmOnDevice();
    expect(fake.create).toHaveBeenCalledTimes(1);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(String(prompt.mock.calls[0][0])).toBe('Answer with one word: OK');
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('runs at most once per page', async () => {
    const { prewarmOnDevice } = await freshRouter();
    await prewarmOnDevice();
    await prewarmOnDevice();
    expect(fake.create).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the model is not ready (it never starts a download by itself)', async () => {
    fake.availability.mockResolvedValue('downloadable');
    const { prewarmOnDevice } = await freshRouter();
    await prewarmOnDevice();
    expect(fake.create).not.toHaveBeenCalled();
  });

  it('does nothing when the browser has no on-device model at all', async () => {
    delete (globalThis as unknown as { LanguageModel?: Fake }).LanguageModel;
    const { prewarmOnDevice } = await freshRouter();
    await expect(prewarmOnDevice()).resolves.toBeUndefined();
  });

  it('swallows a failure and still frees the session', async () => {
    prompt.mockRejectedValue(new Error('boom'));
    const { prewarmOnDevice } = await freshRouter();
    await expect(prewarmOnDevice()).resolves.toBeUndefined();
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
