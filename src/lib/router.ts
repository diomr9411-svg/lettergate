/**
 * The router: the one place that decides where each model step runs.
 *
 * Three steps, three Firebase AI Logic modes, one rule about raw text:
 *
 *   1. readOnDevice   ONLY_ON_DEVICE   reads the RAW letter on the device (card + names to hide).
 *                                       Raw text is allowed here because this mode can never reach the cloud.
 *   2. readWithCloud  PREFER_IN_CLOUD  reads the MASKED letter when there is no on-device model. Needs the user's click.
 *                                       Falls back to the device if the cloud is unreachable.
 *   3. deepHelp       ONLY_IN_CLOUD    deeper help on the MASKED letter, only when the user asks.
 *
 * Steps 2 and 3 take a MaskedText, never a plain string, so passing raw text to the cloud is a compile error.
 * Without Firebase config, step 1 still works on the device alone (Chrome's built-in model).
 */
import type { SchemaRequest } from 'firebase/ai';
import type { MaskedText } from './masked';
import { cloudConfigured, cloudStepsEnabled } from './config';
import { CARD_SCHEMA, parseCard, type LetterCard } from './card';
import {
  DEEP_SCHEMA,
  READ_SCHEMA,
  SYSTEM_DEEP,
  SYSTEM_EXTRACT,
  SYSTEM_READ,
  deepPrompt,
  extractPrompt,
  parseDeep,
  parseFound,
  type DeepAnswer,
  type DeepTask,
} from './prompts';
import { getNano, nanoAvailability, type NanoCreateOptions } from './nano';
import type { Where } from './ledger';

export type RouterErrorCode =
  | 'cloud-not-configured'
  | 'no-on-device-model'
  | 'offline'
  | 'quota'
  | 'app-check'
  | 'cloud-unavailable'
  | 'too-long'
  | 'bad-answer'
  | 'timeout'
  | 'cloud-failed';

export class RouterError extends Error {
  readonly code: RouterErrorCode;
  constructor(code: RouterErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'RouterError';
    this.code = code;
  }
}

export interface StepOutcome<T> {
  value: T;
  where: Exclude<Where, 'rules'>;
  mode: string;
  ms: number;
}

export interface OnDeviceRead {
  card: LetterCard;
  /** Names found in the letter (only strings that really appear in it). */
  persons: string[];
  /** The model's answer exactly as it came back (JSON text). The eval page saves it for the recorded examples. */
  rawAnswer: string;
}

/** Cloud model for the fallback and the deeper-help step (the SDK default for the web is gemini-3.5-flash-lite). */
const CLOUD_MODEL: string = import.meta.env.VITE_CLOUD_MODEL || 'gemini-3.5-flash-lite';

/** Longest we wait for one on-device answer on a slow machine. */
const ON_DEVICE_TIMEOUT_MS = 180_000;

/** German letters in, English answers out. */
const ON_DEVICE_IO = {
  expectedInputs: [{ type: 'text', languages: ['de', 'en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
} satisfies Pick<NanoCreateOptions, 'expectedInputs' | 'expectedOutputs'>;

export const ON_DEVICE_OPTIONS: NanoCreateOptions = ON_DEVICE_IO;

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export function toRouterError(err: unknown): RouterError {
  if (err instanceof RouterError) return err;
  const message = err instanceof Error ? err.message : String(err);
  if (err instanceof DOMException && err.name === 'AbortError') return new RouterError('timeout', 'The step took too long and was stopped.', err);
  // Chrome's Prompt API throws QuotaExceededError when the input does not fit the model's context window.
  // That is about the size of the letter, not about the cloud quota, so it must not reach the quota check below.
  if ((err instanceof Error && err.name === 'QuotaExceededError') || /input (is )?too (large|long)|context window|exceeds? the (input )?(quota|limit)/i.test(message)) {
    return new RouterError('too-long', 'The letter text is too long for this step.', err);
  }
  if (/quota|429|resource.?exhausted|rate.?limit/i.test(message)) return new RouterError('quota', 'The free cloud quota is used up for now.', err);
  // Google answers 403 "free tier is not available for this project" when the free Gemini API is not offered
  // (for example for projects in the EEA, Switzerland or the UK). It is a plan problem, not an App Check problem.
  if (/free tier is not available|set up billing|billing/i.test(message)) return new RouterError('cloud-unavailable', 'The cloud is not available on the free plan here.', err);
  if (/app.?check|appcheck|permission.?denied|403/i.test(message)) return new RouterError('app-check', 'The cloud refused this browser (App Check).', err);
  if (/not valid json|wrong shape/i.test(message)) return new RouterError('bad-answer', message, err);
  if (isOffline()) return new RouterError('offline', 'You are offline.', err);
  if (/failed to fetch|network|load failed/i.test(message)) return new RouterError('offline', 'The cloud could not be reached.', err);
  return new RouterError('cloud-failed', message, err);
}

/** Is Chrome's on-device model ready, downloadable, or missing? */
export const onDeviceStatus = () => nanoAvailability(ON_DEVICE_OPTIONS);

/** Starts the one-time model download. Must be called from a click. */
export async function prepareOnDevice(onProgress: (share: number) => void): Promise<void> {
  const nano = getNano();
  if (!nano) throw new RouterError('no-on-device-model', 'This browser has no built-in AI model.');
  const session = await nano.create({
    ...ON_DEVICE_OPTIONS,
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => onProgress((e as ProgressEvent).loaded));
    },
  });
  session.destroy();
}

let warmedUp = false;

/**
 * Loads Chrome's on-device model into memory ahead of the first read. The first read after the model has been idle was
 * 70 to 107 s on the author's 2015 laptop against 31 s when it was already loaded (28 Nov 2026), so this runs while the
 * reader is still choosing a letter. It sends no letter text (a one-word prompt) and ignores every failure: it is only
 * a speed-up. Runs at most once per page.
 */
export async function prewarmOnDevice(): Promise<void> {
  const nano = getNano();
  if (warmedUp || !nano) return;
  warmedUp = true;
  try {
    if ((await onDeviceStatus()) !== 'available') return;
    const session = await nano.create({ ...ON_DEVICE_OPTIONS });
    try {
      await session.prompt('Answer with one word: OK');
    } finally {
      session.destroy();
    }
  } catch {
    /* warming up is optional */
  }
}

/** Runs one on-device prompt with Chrome's built-in model directly (used when there is no Firebase config). */
async function promptNano(system: string, prompt: string, schema: object): Promise<string> {
  const nano = getNano();
  if (!nano || (await onDeviceStatus()) !== 'available') {
    throw new RouterError('no-on-device-model', 'The on-device model is not ready.');
  }
  const session = await nano.create({ ...ON_DEVICE_OPTIONS, initialPrompts: [{ role: 'system', content: system }] });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ON_DEVICE_TIMEOUT_MS);
  try {
    return await session.prompt(prompt, { responseConstraint: schema, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    session.destroy();
  }
}

/**
 * Step 1: read the RAW letter on the device. Never reaches the cloud: with Firebase it uses ONLY_ON_DEVICE,
 * which throws instead of falling back; without Firebase it talks to the built-in model directly.
 */
export async function readOnDevice(rawLetter: string): Promise<StepOutcome<OnDeviceRead>> {
  const t0 = performance.now();
  try {
    let text: string;
    let mode: string;
    if (cloudConfigured) {
      const { getAi } = await import('./firebase');
      const { getGenerativeModel, InferenceMode } = await import('firebase/ai');
      const ai = getAi();
      if (!ai) throw new RouterError('cloud-not-configured', 'The cloud is not set up in this build.');
      const model = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_ON_DEVICE,
        onDeviceParams: {
          createOptions: {
            ...ON_DEVICE_IO,
            initialPrompts: [{ role: 'system', content: [{ type: 'text', value: SYSTEM_READ }] }],
          },
          promptOptions: { responseConstraint: READ_SCHEMA },
        },
      });
      text = (await model.generateContent(extractPrompt(rawLetter))).response.text();
      mode = 'only on-device';
    } else {
      text = await promptNano(SYSTEM_READ, extractPrompt(rawLetter), READ_SCHEMA);
      mode = 'on-device (built-in model)';
    }
    const { persons } = parseFound(text, rawLetter);
    return { value: { card: parseCard(text), persons, rawAnswer: text }, where: 'on_device', mode, ms: performance.now() - t0 };
  } catch (err) {
    const mapped = toRouterError(err);
    // ONLY_ON_DEVICE throws a plain error when the model is missing; say so in plain words.
    if (mapped.code === 'cloud-failed' && /on-?device|not available|unsupported/i.test(mapped.message)) {
      throw new RouterError('no-on-device-model', 'The on-device model is not ready.');
    }
    throw mapped;
  }
}

/** Step 2: read the MASKED letter with the cloud, when there is no on-device model. The user has clicked for this. */
export async function readWithCloud(masked: MaskedText): Promise<StepOutcome<LetterCard>> {
  const t0 = performance.now();
  if (!cloudStepsEnabled) throw new RouterError('cloud-not-configured', 'The cloud steps are not available in this build.');
  try {
    const { getAi } = await import('./firebase');
    const { getGenerativeModel, InferenceMode, InferenceSource } = await import('firebase/ai');
    const ai = getAi();
    if (!ai) throw new RouterError('cloud-not-configured', 'The cloud is not set up in this build.');
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.PREFER_IN_CLOUD,
      onDeviceParams: {
        createOptions: {
          ...ON_DEVICE_IO,
          initialPrompts: [{ role: 'system', content: [{ type: 'text', value: SYSTEM_EXTRACT }] }],
        },
        promptOptions: { responseConstraint: CARD_SCHEMA },
      },
      inCloudParams: {
        model: CLOUD_MODEL,
        systemInstruction: SYSTEM_EXTRACT,
        generationConfig: { responseMimeType: 'application/json', responseSchema: CARD_SCHEMA as unknown as SchemaRequest },
      },
    });
    const result = await model.generateContent(extractPrompt(masked));
    const where = result.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on_device' : 'in_cloud';
    return { value: parseCard(result.response.text()), where, mode: 'prefer in-cloud', ms: performance.now() - t0 };
  } catch (err) {
    throw toRouterError(err);
  }
}

/** Step 3: deeper help from the big cloud model, on the MASKED letter, only after the user asks. */
export async function deepHelp(masked: MaskedText, task: DeepTask): Promise<StepOutcome<DeepAnswer>> {
  const t0 = performance.now();
  if (!cloudStepsEnabled) throw new RouterError('cloud-not-configured', 'The cloud steps are not available in this build.');
  if (isOffline()) throw new RouterError('offline', 'You are offline.');
  try {
    const { getAi } = await import('./firebase');
    const { getGenerativeModel, InferenceMode } = await import('firebase/ai');
    const ai = getAi();
    if (!ai) throw new RouterError('cloud-not-configured', 'The cloud is not set up in this build.');
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: {
        model: CLOUD_MODEL,
        systemInstruction: SYSTEM_DEEP,
        generationConfig: { responseMimeType: 'application/json', responseSchema: DEEP_SCHEMA as unknown as SchemaRequest },
      },
    });
    const result = await model.generateContent(deepPrompt(masked, task));
    return { value: parseDeep(result.response.text()), where: 'in_cloud', mode: 'only in cloud', ms: performance.now() - t0 };
  } catch (err) {
    throw toRouterError(err);
  }
}
