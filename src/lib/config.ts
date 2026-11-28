/** Build-time switches. Kept tiny and free of imports so the first screen can read it without loading Firebase. */
const env = import.meta.env;

/** Set VITE_CLOUD_ENABLED=false to build a version without Firebase at all (Chrome's built-in model only). */
export const cloudDisabledByBuild: boolean = env.VITE_CLOUD_ENABLED === 'false';

/** Firebase is set up in this build, so Firebase AI Logic can be used (also for the on-device-only read). */
export const cloudConfigured: boolean =
  !cloudDisabledByBuild && Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);

/**
 * Set VITE_CLOUD_STEPS=false to keep Firebase AI Logic for the on-device read (ONLY_ON_DEVICE) but switch the two
 * cloud steps off (reading with the cloud, deeper help). The public demo is built like this: Google does not offer the
 * free Gemini tier for the author's project (HTTP 403, 27 and 28 Nov 2026), and the hosted build has no App Check key.
 */
export const cloudStepsOff: boolean = env.VITE_CLOUD_STEPS === 'false';

/** The cloud steps can run: Firebase is set up, and they were not switched off. */
export const cloudStepsEnabled: boolean = cloudConfigured && !cloudStepsOff;
