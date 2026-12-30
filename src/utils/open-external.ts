import { Linking } from 'react-native';

import { toSafeExternalUrl } from './url';

/** Opens a server-provided URL only when it is HTTPS (or a local dev URL). */
export const openExternalUrl = (raw: string | null | undefined): void => {
  const url = toSafeExternalUrl(raw);
  if (url === null) return;
  void Linking.openURL(url).catch(() => undefined);
};
