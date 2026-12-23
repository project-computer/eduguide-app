import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  analyticsEventNames,
  createAnalyticsEvent,
  eventPropertiesSchemas,
  allowedPropertyKeys,
  parseAnalyticsEvent,
  type AnalyticsContext,
  type AnalyticsEventDraft,
} from '../event-schema';

const context: AnalyticsContext = {
  occurredAt: '2026-01-01T12:00:00.000Z',
  appVersion: '1.0.0',
  platform: 'android',
};

const drafts: readonly AnalyticsEventDraft[] = [
  { name: 'activation', properties: { method: 'sign_in' } },
  { name: 'app_open', properties: { coldStart: true } },
  {
    name: 'error_reported',
    properties: { errorType: 'TypeError', message: 'Network request failed', handled: false },
  },
  { name: 'exam_save_failure', properties: { reason: 'offline' } },
  { name: 'exam_submit_failure', properties: { reason: 'rejected' } },
  { name: 'screen_view', properties: { screen: 'examination/attempt' } },
  { name: 'sync_failure', properties: { operation: 'answer_save', reason: 'offline' } },
];

/** Simulates an untyped caller (JS, cached payload, vendor SDK). */
const asDraft = (value: unknown): AnalyticsEventDraft => value as AnalyticsEventDraft;

test('the catalogue covers every event name exactly once', () => {
  assert.deepEqual(
    drafts.map((draft) => draft.name).sort(),
    [...analyticsEventNames].sort(),
  );
});

test('every catalogue event parses and keeps exactly the documented fields', () => {
  for (const draft of drafts) {
    const event = createAnalyticsEvent(draft, context);
    assert.ok(event, `expected ${draft.name} to parse`);
    assert.deepEqual(event, { ...draft, ...context });
    assert.deepEqual(Object.keys(event).sort(), [
      'appVersion',
      'name',
      'occurredAt',
      'platform',
      'properties',
    ]);
  }
});

test('an unknown event name is rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'note_saved',
      occurredAt: context.occurredAt,
      appVersion: context.appVersion,
      platform: context.platform,
      properties: {},
    }),
    null,
  );
});

test('extra top-level fields are rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'app_open',
      occurredAt: context.occurredAt,
      appVersion: context.appVersion,
      platform: context.platform,
      properties: { coldStart: true },
      token: 'synthetic-token',
    }),
    null,
  );
});

test('extra property fields are rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'app_open',
      occurredAt: context.occurredAt,
      appVersion: context.appVersion,
      platform: context.platform,
      properties: { coldStart: true, noteBody: 'private note' },
    }),
    null,
  );
});

test('nested property objects are rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'sync_failure',
      occurredAt: context.occurredAt,
      appVersion: context.appVersion,
      platform: context.platform,
      properties: { operation: 'answer_save', reason: 'offline', metadata: { token: 'secret' } },
    }),
    null,
  );
});

test('a non-ISO occurredAt is rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'app_open',
      occurredAt: 'yesterday',
      appVersion: context.appVersion,
      platform: context.platform,
      properties: { coldStart: true },
    }),
    null,
  );
});

test('an overlong app version is rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'app_open',
      occurredAt: context.occurredAt,
      appVersion: 'v'.repeat(33),
      platform: context.platform,
      properties: { coldStart: true },
    }),
    null,
  );
});

test('screen names must be bounded slugs', () => {
  assert.equal(
    createAnalyticsEvent(
      { name: 'screen_view', properties: { screen: 'Examination Attempt' } },
      context,
    ),
    null,
  );
  assert.ok(
    createAnalyticsEvent({ name: 'screen_view', properties: { screen: 'practice/[id]' } }, context),
  );
});

test('missing required properties are rejected', () => {
  assert.equal(
    parseAnalyticsEvent({
      name: 'sync_failure',
      occurredAt: context.occurredAt,
      appVersion: context.appVersion,
      platform: context.platform,
      properties: { operation: 'answer_save' },
    }),
    null,
  );
});

test('an untyped caller cannot smuggle extra properties past the schema', () => {
  const smuggled = asDraft({ name: 'app_open', properties: { coldStart: true, token: 'x' } });
  assert.equal(createAnalyticsEvent(smuggled, context), null);
});

test('allowedPropertyKeys mirrors each property schema', () => {
  for (const name of analyticsEventNames) {
    assert.deepEqual(allowedPropertyKeys(name), Object.keys(eventPropertiesSchemas[name].shape));
  }
});
