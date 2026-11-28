/**
 * Firebase setup: app, App Check and the AI Logic service.
 * Loaded lazily (dynamic import) so the first screen does not pay for it.
 * Config comes from VITE_* variables (see .env.example). No keys live in the repo.
 */
import { getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

import { cloudConfigured } from './config';

const env = import.meta.env;

let cached: AI | null = null;

/** Returns the AI Logic service, or null if this build has no Firebase config. */
export function getAi(): AI | null {
  if (!cloudConfigured) return null;
  if (cached) return cached;

  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    });

  // App Check is required by Firebase AI Logic.
  // Local development uses a debug token (printed once in the browser console; register it in the Firebase console).
  // The hosted site uses the reCAPTCHA v3 provider.
  // The token lives only in .env.development.local (never read by a production build). It is written as a direct
  // `import.meta.env.X` access inside an `import.meta.env.DEV` branch so the bundler drops it from production builds.
  if (import.meta.env.DEV) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(env.VITE_RECAPTCHA_SITE_KEY || 'debug-only-no-site-key'),
    isTokenAutoRefreshEnabled: true,
  });

  cached = getAI(app, { backend: new GoogleAIBackend() });
  return cached;
}
