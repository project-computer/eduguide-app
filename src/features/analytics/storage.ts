/**
 * Persistence for the analytics opt-out flag.
 *
 * The flag is not sensitive, so it lives in expo-sqlite's key-value store
 * rather than the keychain. The native module is imported lazily so this
 * module stays loadable in Node tests and the app never blocks on storage.
 */

export const ANALYTICS_OPT_OUT_KEY = 'eduguide.analytics.opt-out.v1';

const keyValueStore = () => import('expo-sqlite/kv-store');

/** Missing or unreadable storage keeps the default: analytics enabled. */
export const loadAnalyticsOptOut = async (): Promise<boolean> => {
  try {
    const store = await keyValueStore();
    return (await store.default.getItem(ANALYTICS_OPT_OUT_KEY)) === 'true';
  } catch {
    return false;
  }
};

export const saveAnalyticsOptOut = async (optOut: boolean): Promise<void> => {
  const store = await keyValueStore();
  await store.default.setItem(ANALYTICS_OPT_OUT_KEY, optOut ? 'true' : 'false');
};
