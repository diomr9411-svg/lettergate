import { redact, type ExtraSecrets, type RedactionResult } from './redact';
import type { MaskedText } from './masked';

export interface MaskedLetter extends Omit<RedactionResult, 'masked'> {
  masked: MaskedText;
}

/**
 * The only place that creates a MaskedText.
 * Everything that may talk to the cloud takes a MaskedText, never a raw string.
 */
export function maskLetter(raw: string, extra: ExtraSecrets = {}): MaskedLetter {
  const result = redact(raw, extra);
  return { ...result, masked: result.masked as MaskedText };
}
