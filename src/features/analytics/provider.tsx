/**
 * React wiring for analytics: creates one client, restores the persisted
 * opt-out flag and exposes `useAnalytics()` to screens and hooks.
 *
 * The client starts disabled so no event can slip out before the stored
 * preference is known; `ready` flips once it has been read.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  createAnalytics,
  type AnalyticsClient,
  type AnalyticsTransport,
} from './client';
import type { AnalyticsPlatform } from './event-schema';
import { loadAnalyticsOptOut, saveAnalyticsOptOut } from './storage';

export type AnalyticsContextValue = {
  enabled: boolean;
  ready: boolean;
  track: AnalyticsClient['track'];
  captureError: AnalyticsClient['captureError'];
  setEnabled: (enabled: boolean) => void;
};

const AnalyticsContext = createContext<AnalyticsContextValue | null>(null);

export const useAnalytics = (): AnalyticsContextValue => {
  const value = useContext(AnalyticsContext);
  if (value === null) {
    throw new Error('useAnalytics must be used inside <AnalyticsProvider>.');
  }
  return value;
};

export type AnalyticsProviderProps = {
  children: ReactNode;
  transport?: AnalyticsTransport;
  now?: () => Date;
  appVersion?: string;
  platform?: AnalyticsPlatform;
};

export const AnalyticsProvider = ({
  children,
  transport,
  now,
  appVersion,
  platform,
}: AnalyticsProviderProps) => {
  const enabledRef = useRef(false);
  const [enabled, setEnabledState] = useState(false);
  const [ready, setReady] = useState(false);

  const client = useMemo(
    () =>
      createAnalytics({
        transport,
        now,
        appVersion,
        platform,
        isEnabled: () => enabledRef.current,
      }),
    [transport, now, appVersion, platform],
  );

  useEffect(() => {
    let cancelled = false;
    void loadAnalyticsOptOut().then((optOut) => {
      if (cancelled) return;
      const next = !optOut;
      enabledRef.current = next;
      client.setEnabled(next);
      setEnabledState(next);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [client]);

  const setEnabled = useCallback(
    (next: boolean): void => {
      enabledRef.current = next;
      client.setEnabled(next);
      setEnabledState(next);
      void saveAnalyticsOptOut(!next).catch(() => undefined);
    },
    [client],
  );

  const value = useMemo<AnalyticsContextValue>(
    () => ({
      enabled,
      ready,
      track: client.track,
      captureError: client.captureError,
      setEnabled,
    }),
    [enabled, ready, client, setEnabled],
  );

  return <AnalyticsContext value={value}>{children}</AnalyticsContext>;
};
