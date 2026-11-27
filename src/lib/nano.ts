/**
 * Thin typed wrapper around Chrome's built-in Prompt API (Gemini Nano).
 * The app itself calls Gemini through Firebase AI Logic; this wrapper is used
 * for the availability check and for the direct on-device test page (g1.html).
 */

export type NanoAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available' | 'api-missing';

export interface NanoCreateOptions {
  expectedInputs?: { type: 'text' | 'image' | 'audio'; languages?: string[] }[];
  expectedOutputs?: { type: 'text'; languages?: string[] }[];
  initialPrompts?: { role: 'system' | 'user' | 'assistant'; content: string }[];
  monitor?: (monitor: EventTarget) => void;
  signal?: AbortSignal;
}

export interface NanoSession {
  prompt(input: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>;
  destroy(): void;
}

export interface NanoStatic {
  availability(options?: NanoCreateOptions): Promise<Exclude<NanoAvailability, 'api-missing'>>;
  create(options?: NanoCreateOptions): Promise<NanoSession>;
}

export function getNano(): NanoStatic | undefined {
  // Development only: add ?nodevice to the address to try the "no on-device model" path in a browser that has one.
  if (import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('nodevice')) {
    return undefined;
  }
  return (globalThis as unknown as { LanguageModel?: NanoStatic }).LanguageModel;
}

export async function nanoAvailability(options?: NanoCreateOptions): Promise<NanoAvailability> {
  const nano = getNano();
  if (!nano) return 'api-missing';
  try {
    return await nano.availability(options);
  } catch {
    return 'unavailable';
  }
}
