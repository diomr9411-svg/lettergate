/** Build-time switches. Kept tiny and free of imports so the first screen can read it without loading Firebase. */
const env = import.meta.env;

/** Set VITE_CLOUD_ENABLED=false to build a version whose cloud steps are switched off (on-device only). */
export const cloudDisabledByBuild: boolean = env.VITE_CLOUD_ENABLED === 'false';

export const cloudConfigured: boolean =
  !cloudDisabledByBuild && Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);
