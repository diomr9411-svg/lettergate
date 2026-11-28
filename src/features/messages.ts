import type { NanoAvailability } from '../lib/nano';
import type { RouterErrorCode } from '../lib/router';

export interface ErrorCopy {
  title: string;
  body: string;
}

/** Error text comes from this map, keyed by code. Each message says what happened and what to do. */
export const ERROR_COPY: Record<RouterErrorCode, ErrorCopy> = {
  'no-on-device-model': {
    title: 'The on-device model is not ready',
    body: 'Download it once with the button at the top (a few GB). It runs on this device, so the letter does not leave it.',
  },
  'cloud-not-configured': {
    title: 'The cloud is not set up in this build',
    body: 'Reading on your device still works once the model is downloaded.',
  },
  offline: {
    title: 'You are offline',
    body: 'Reading on your device works offline once the model is downloaded. Cloud help needs a connection.',
  },
  quota: {
    title: 'The free cloud quota is used up for now',
    body: 'Try again later. Reading on your device does not use the quota.',
  },
  'app-check': {
    title: 'The cloud refused this browser',
    body: 'The security check (App Check) did not pass. Reload the page and try again.',
  },
  'cloud-unavailable': {
    title: 'Cloud help is not available here',
    body: 'Google does not offer its free Gemini tier for this project (it is not offered in Germany, the rest of the EEA, Switzerland and the UK), so it declined the request and no answer came back. Only the masked text was sent, never the raw letter. Reading with the AI on your device still works in Chrome on a computer once its model is downloaded.',
  },
  'too-long': {
    title: 'The text is too long for the AI on your device',
    body: 'Paste only the letter itself, without e-mail headers or other letters, or read it in parts.',
  },
  'bad-answer': {
    title: 'The answer did not have the expected shape',
    body: 'Nothing was lost. Try again; a shorter letter text can help.',
  },
  timeout: {
    title: 'This took too long',
    body: 'The step was stopped. Try again.',
  },
  'cloud-failed': {
    title: 'The cloud request failed',
    body: 'Try again in a moment.',
  },
};

/** True when there is nothing the reader can press to fix this error (no model to download, no cloud on this plan). */
export function isDeadEnd(code: RouterErrorCode, nano: NanoAvailability): boolean {
  // Nothing to press: the same text would fail the same way. Editing the text clears the message.
  if (code === 'cloud-unavailable' || code === 'too-long') return true;
  return code === 'no-on-device-model' && nano !== 'downloadable' && nano !== 'downloading';
}

/** The text for an error; "no on-device model" reads differently when the browser cannot download one at all. */
export function errorCopy(code: RouterErrorCode, nano: NanoAvailability): ErrorCopy {
  if (code === 'no-on-device-model' && isDeadEnd(code, nano)) {
    return {
      title: 'This browser cannot run the AI on your device',
      body: 'Use Chrome on a desktop computer (version 139 or newer). Reading with the cloud needs this build to be set up with Firebase. Nothing was sent anywhere.',
    };
  }
  return ERROR_COPY[code];
}
