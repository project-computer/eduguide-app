import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createAnalytics,
  createConsoleTransport,
  type AnalyticsTransport,
} from '../client';
import type { AnalyticsEvent, AnalyticsEventDraft } from '../event-schema';

const appOpen: AnalyticsEventDraft = { name: 'app_open', properties: { coldStart: true } };

/** Simulates an untyped caller (JS, cached payload, vendor SDK). */
const asDraft = (value: unknown): AnalyticsEventDraft => value as AnalyticsEventDraft;

const fixedNow = (): Date => new Date('2026-01-01T12:00:00.000Z');

type Recording = {
  transport: AnalyticsTransport;
  events: AnalyticsEvent[];
  exceptions: unknown[];
};

const createRecordingTransport = (): Recording => {
  const events: AnalyticsEvent[] = [];
  const exceptions: unknown[] = [];
  return {
    events,
    exceptions,
    transport: {
      send: (event) => {
        events.push(event);
      },
      captureException: (error) => {
        exceptions.push(error);
      },
    },
  };
};

test('track sends a schema-valid event with the app context', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({
    transport,
    now: fixedNow,
    appVersion: '1.2.3',
    platform: 'ios',
  });

  client.track(appOpen);

  assert.equal(events.length, 1);
  const [event] = events;
  assert.deepEqual(event, {
    name: 'app_open',
    occurredAt: '2026-01-01T12:00:00.000Z',
    appVersion: '1.2.3',
    platform: 'ios',
    properties: { coldStart: true },
  });
});

test('the default transport is a no-op and analytics starts enabled', () => {
  const client = createAnalytics();
  assert.equal(client.isEnabled(), true);
  assert.doesNotThrow(() => client.track(appOpen));
});

test('isEnabled seeds the initial state', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, isEnabled: () => false });
  client.track(appOpen);
  assert.equal(events.length, 0);
});

test('setEnabled(false) stops events and setEnabled(true) resumes them', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });

  client.setEnabled(false);
  client.track(appOpen);
  assert.equal(events.length, 0);

  client.setEnabled(true);
  client.track(appOpen);
  assert.equal(events.length, 1);
});

test('unknown event names are dropped', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });
  client.track(asDraft({ name: 'note_saved', properties: { noteId: 'n1' } }));
  assert.equal(events.length, 0);
});

test('forbidden property fields are stripped before the transport sees them', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });
  client.track(
    asDraft({
      name: 'sync_failure',
      properties: {
        operation: 'answer_save',
        reason: 'offline',
        token: 'synthetic-token',
        noteBody: 'private note',
        fileName: 'homework.pdf',
      },
    }),
  );

  assert.equal(events.length, 1);
  const [event] = events;
  assert.deepEqual(event?.properties, { operation: 'answer_save', reason: 'offline' });
  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes('private note'), false);
  assert.equal(serialized.includes('synthetic-token'), false);
  assert.equal(serialized.includes('homework.pdf'), false);
});

test('an event whose required properties were dropped is not sent', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });
  client.track(asDraft({ name: 'screen_view', properties: { screen: 'word '.repeat(40) } }));
  assert.equal(events.length, 0);
});

test('captureError sends a bounded, stack-free error event', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });
  const error = new TypeError('failed token=super-secret-value');
  error.stack = 'TypeError: failed\n    at /home/sam/private/notes.ts:1:1';

  client.captureError(error, { handled: false });

  assert.equal(events.length, 1);
  const [event] = events;
  assert.equal(event?.name, 'error_reported');
  assert.deepEqual(event?.properties, {
    errorType: 'TypeError',
    message: 'failed token=[redacted]',
    handled: false,
  });
  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes('super-secret-value'), false);
  assert.equal(serialized.includes('/home/sam'), false);
});

test('captureError defaults to handled and respects opt-out', () => {
  const { transport, events, exceptions } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });

  client.captureError(new Error('boom'));
  client.setEnabled(false);
  client.captureError(new Error('ignored'));

  assert.equal(events.length, 1);
  const [event] = events;
  if (event?.name !== 'error_reported') assert.fail('expected an error_reported event');
  assert.equal(event.properties.handled, true);
  assert.equal(exceptions.length, 1);
});

test('the vendor seam receives the raw error and the redacted event', () => {
  const { transport, events, exceptions } = createRecordingTransport();
  const client = createAnalytics({ transport, now: fixedNow });
  const error = new Error('boom');

  client.captureError(error);

  assert.deepEqual(exceptions, [error]);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.name, 'error_reported');
});

test('a throwing transport never escapes track or captureError', () => {
  const client = createAnalytics({
    transport: {
      send: () => {
        throw new Error('transport down');
      },
      captureException: () => {
        throw new Error('reporter down');
      },
    },
    now: fixedNow,
  });
  assert.doesNotThrow(() => client.track(appOpen));
  assert.doesNotThrow(() => client.captureError(new Error('boom')));
});

test('an invalid clock drops the event', () => {
  const { transport, events } = createRecordingTransport();
  const client = createAnalytics({ transport, now: () => new Date('not a date') });
  client.track(appOpen);
  assert.equal(events.length, 0);
});

test('the console transport prints the redacted event only', () => {
  const lines: string[] = [];
  const transport = createConsoleTransport({ log: (line) => lines.push(line) });
  transport.send({
    name: 'sync_failure',
    occurredAt: '2026-01-01T12:00:00.000Z',
    appVersion: '1.0.0',
    platform: 'android',
    properties: { operation: 'answer_save', reason: 'offline' },
  });
  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.includes('sync_failure'), true);
  assert.equal(lines[0]?.includes('answer_save'), true);
});
