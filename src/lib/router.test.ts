import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Firebase SDK is replaced by a recorder, so these tests check WHICH mode each step uses and WHAT text it is given.
const generateContent = vi.fn();
const getGenerativeModel = vi.fn((_ai: unknown, _params: unknown) => ({ generateContent }));

const flags = vi.hoisted(() => ({ cloudStepsEnabled: true }));
vi.mock('./config', () => ({
  cloudConfigured: true,
  get cloudStepsEnabled() {
    return flags.cloudStepsEnabled;
  },
}));
vi.mock('./firebase', () => ({ getAi: () => ({ fake: 'ai' }) }));
vi.mock('firebase/ai', () => ({
  getGenerativeModel: (ai: unknown, params: unknown) => getGenerativeModel(ai, params),
  InferenceMode: {
    PREFER_ON_DEVICE: 'prefer_on_device',
    ONLY_ON_DEVICE: 'only_on_device',
    ONLY_IN_CLOUD: 'only_in_cloud',
    PREFER_IN_CLOUD: 'prefer_in_cloud',
  },
  InferenceSource: { ON_DEVICE: 'on_device', IN_CLOUD: 'in_cloud' },
}));

import { maskLetter } from './mask';
import { deepHelp, readOnDevice, readWithCloud, RouterError } from './router';

const samples = new URL('../../public/samples/', import.meta.url);
const gold = JSON.parse(readFileSync(new URL('gold.json', samples), 'utf8')) as {
  letters: { file: string; must_mask: { text: string; kind: string }[] }[];
};
const L1 = gold.letters[0];
const rawL1 = readFileSync(new URL(L1.file, samples), 'utf8').replace(/\r\n/g, '\n');
const ownData = L1.must_mask.filter((m) => m.kind !== 'third_party').map((m) => m.text);

const answer = (json: object, source = 'on_device') => ({
  response: { text: () => JSON.stringify(json), inferenceSource: source },
});

const cardJson = { letter_kind: 'request for documents', sender: 'Ausländerbehörde', deadlines: [{ date: '2026-12-15' }], amounts: [], persons: ['Ananya Rao-Beispiel'] };

beforeEach(() => {
  generateContent.mockReset();
  getGenerativeModel.mockClear();
});

describe('which Firebase AI Logic mode each step uses', () => {
  it('reads the RAW letter with ONLY_ON_DEVICE and no cloud settings at all', async () => {
    generateContent.mockResolvedValue(answer(cardJson));
    const out = await readOnDevice(rawL1);
    const params = getGenerativeModel.mock.calls[0][1] as { mode: string; inCloudParams?: unknown };
    expect(params.mode).toBe('only_on_device');
    expect(params.inCloudParams).toBeUndefined();
    expect(out.where).toBe('on_device');
    expect(out.value.persons).toEqual(['Ananya Rao-Beispiel']);
    expect(out.value.card.deadlines).toEqual([{ date: '2026-12-15' }]);
  });

  it('reads the MASKED letter with PREFER_IN_CLOUD when there is no on-device model', async () => {
    generateContent.mockResolvedValue(answer(cardJson, 'in_cloud'));
    const masked = maskLetter(rawL1, { persons: ['Ananya Rao-Beispiel'] }).masked;
    const out = await readWithCloud(masked);
    expect((getGenerativeModel.mock.calls[0][1] as { mode: string }).mode).toBe('prefer_in_cloud');
    expect(out.where).toBe('in_cloud');
  });

  it('asks for deeper help with ONLY_IN_CLOUD', async () => {
    generateContent.mockResolvedValue(answer({ explanation_en: 'x', checklist: [], reply_de: '', reply_en: '', caveats: [] }, 'in_cloud'));
    await deepHelp(maskLetter(rawL1).masked, 'explain');
    expect((getGenerativeModel.mock.calls[0][1] as { mode: string }).mode).toBe('only_in_cloud');
  });
});

describe('the privacy rule: nothing personal reaches a step that can use the cloud', () => {
  it('never puts the reader\'s own data into a cloud-capable call', async () => {
    generateContent.mockResolvedValue(answer(cardJson, 'in_cloud'));
    const masked = maskLetter(rawL1, { persons: ['Ananya Rao-Beispiel'] }).masked;
    await readWithCloud(masked);
    generateContent.mockResolvedValue(answer({ explanation_en: 'x', checklist: [], reply_de: '', reply_en: '', caveats: [] }, 'in_cloud'));
    await deepHelp(masked, 'reply_more_time');

    expect(generateContent).toHaveBeenCalledTimes(2);
    const everythingSent = JSON.stringify([...generateContent.mock.calls, ...getGenerativeModel.mock.calls]);
    for (const secret of ownData) expect(everythingSent).not.toContain(secret);
    expect(everythingSent).toContain('[PERSON_1]');
  });

  it('is the only step that is given the raw letter, and that step cannot reach the cloud', async () => {
    generateContent.mockResolvedValue(answer(cardJson));
    await readOnDevice(rawL1);
    expect(JSON.stringify(generateContent.mock.calls)).toContain('ABH-2026-004711');
    const modes = getGenerativeModel.mock.calls.map((c) => (c[1] as { mode: string }).mode);
    expect(modes).toEqual(['only_on_device']);
  });
});

describe('errors', () => {
  it('says "no on-device model" when ONLY_ON_DEVICE cannot run', async () => {
    generateContent.mockRejectedValue(new Error('On-device model is not available'));
    await expect(readOnDevice(rawL1)).rejects.toMatchObject({ code: 'no-on-device-model' });
  });

  it('maps a quota error from the cloud', async () => {
    generateContent.mockRejectedValue(new Error('429 quota exceeded'));
    const err = await deepHelp(maskLetter(rawL1).masked, 'explain').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RouterError);
    expect((err as RouterError).code).toBe('quota');
  });

  it('maps an answer that is not JSON', async () => {
    generateContent.mockResolvedValue({ response: { text: () => 'Sorry', inferenceSource: 'on_device' } });
    await expect(readOnDevice(rawL1)).rejects.toMatchObject({ code: 'bad-answer' });
  });
});

describe('the public demo build (cloud steps switched off, Firebase still used on the device)', () => {
  beforeEach(() => {
    flags.cloudStepsEnabled = false;
  });
  afterEach(() => {
    flags.cloudStepsEnabled = true;
  });

  it('still reads on the device through Firebase AI Logic ONLY_ON_DEVICE', async () => {
    generateContent.mockResolvedValue(answer(cardJson));
    const out = await readOnDevice(rawL1);
    expect((getGenerativeModel.mock.calls[0][1] as { mode: string }).mode).toBe('only_on_device');
    expect(out.where).toBe('on_device');
  });

  it('refuses both cloud steps without calling the SDK at all', async () => {
    const masked = maskLetter(rawL1).masked;
    await expect(readWithCloud(masked)).rejects.toMatchObject({ code: 'cloud-not-configured' });
    await expect(deepHelp(masked, 'explain')).rejects.toMatchObject({ code: 'cloud-not-configured' });
    expect(getGenerativeModel).not.toHaveBeenCalled();
    expect(generateContent).not.toHaveBeenCalled();
  });
});
