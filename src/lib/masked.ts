/**
 * A string that went through the masking rules (see mask.ts).
 *
 * Only this type may be passed to code that can reach the cloud (router.ts).
 * A raw letter is a plain `string`, so passing it by mistake is a compile error.
 */
export type MaskedText = string & { readonly __brand: 'MaskedText' };
