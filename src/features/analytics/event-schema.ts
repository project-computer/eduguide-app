/**
 * The complete analytics event catalogue.
 *
 * Every event that leaves the app has exactly five fields: `name`,
 * `occurredAt`, `appVersion`, `platform` and a flat `properties` bag. Each
 * event's properties are an explicit, strict allowlist of bounded primitives -
 * there is no free-form object anywhere in the schema. Anything else is
 * rejected here and stripped by the redactor before that.
 */

import { z } from 'zod';

export const MAX_APP_VERSION_LENGTH = 32;
export const MAX_SHORT_TEXT_LENGTH = 120;
export const MAX_ERROR_TYPE_LENGTH = 64;

export const platformSchema = z.enum(['android', 'ios', 'web', 'unknown']);
export type AnalyticsPlatform = z.infer<typeof platformSchema>;

export const failureReasonSchema = z.enum([
  'offline',
  'unauthorized',
  'rejected',
  'conflict',
  'unknown',
]);
export type FailureReason = z.infer<typeof failureReasonSchema>;

export const syncOperationSchema = z.enum([
  'fetch',
  'answer_save',
  'attempt_start',
  'submit',
  'local_store',
]);
export type SyncOperation = z.infer<typeof syncOperationSchema>;

const occurredAtSchema = z.iso.datetime();
const appVersionSchema = z.string().min(1).max(MAX_APP_VERSION_LENGTH);

const appOpenProperties = z.strictObject({
  coldStart: z.boolean(),
});

const syncFailureProperties = z.strictObject({
  operation: syncOperationSchema,
  reason: failureReasonSchema,
});

const examFailureProperties = z.strictObject({
  reason: failureReasonSchema,
});

const activationProperties = z.strictObject({
  method: z.enum(['sign_in', 'session_restore']),
});

const screenViewProperties = z.strictObject({
  screen: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9[\]()/_:-]+$/, 'screen names are bounded slugs'),
});

const errorReportedProperties = z.strictObject({
  errorType: z.string().min(1).max(MAX_ERROR_TYPE_LENGTH),
  message: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH).optional(),
  handled: z.boolean(),
});

/** Property schema per event. This object is the single source of truth. */
export const eventPropertiesSchemas = {
  activation: activationProperties,
  app_open: appOpenProperties,
  error_reported: errorReportedProperties,
  exam_save_failure: examFailureProperties,
  exam_submit_failure: examFailureProperties,
  screen_view: screenViewProperties,
  sync_failure: syncFailureProperties,
} as const;

export type AnalyticsEventName = keyof typeof eventPropertiesSchemas;

export const analyticsEventNames = Object.keys(
  eventPropertiesSchemas,
) as readonly AnalyticsEventName[];

export type AnalyticsProperties = {
  [Name in AnalyticsEventName]: z.infer<(typeof eventPropertiesSchemas)[Name]>;
};

/** What a call site hands to `track`: a name plus its allowed properties. */
export type AnalyticsEventDraft = {
  [Name in AnalyticsEventName]: { name: Name; properties: AnalyticsProperties[Name] };
}[AnalyticsEventName];

const baseShape = {
  occurredAt: occurredAtSchema,
  appVersion: appVersionSchema,
  platform: platformSchema,
} as const;

export const analyticsEventSchema = z.discriminatedUnion('name', [
  z.strictObject({ ...baseShape, name: z.literal('activation'), properties: activationProperties }),
  z.strictObject({ ...baseShape, name: z.literal('app_open'), properties: appOpenProperties }),
  z.strictObject({
    ...baseShape,
    name: z.literal('error_reported'),
    properties: errorReportedProperties,
  }),
  z.strictObject({
    ...baseShape,
    name: z.literal('exam_save_failure'),
    properties: examFailureProperties,
  }),
  z.strictObject({
    ...baseShape,
    name: z.literal('exam_submit_failure'),
    properties: examFailureProperties,
  }),
  z.strictObject({ ...baseShape, name: z.literal('screen_view'), properties: screenViewProperties }),
  z.strictObject({ ...baseShape, name: z.literal('sync_failure'), properties: syncFailureProperties }),
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;

export type AnalyticsContext = {
  occurredAt: string;
  appVersion: string;
  platform: AnalyticsPlatform;
};

export const isAnalyticsEventName = (value: string): value is AnalyticsEventName =>
  Object.hasOwn(eventPropertiesSchemas, value);

/** The property allowlist for an event, used by the redactor. */
export const allowedPropertyKeys = (name: AnalyticsEventName): readonly string[] =>
  Object.keys(eventPropertiesSchemas[name].shape);

/** Validate at the edge: anything that does not match the catalogue is dropped. */
export const parseAnalyticsEvent = (input: unknown): AnalyticsEvent | null => {
  const result = analyticsEventSchema.safeParse(input);
  return result.success ? result.data : null;
};

/** Build a validated event, or null when the draft does not fit the catalogue. */
export const createAnalyticsEvent = (
  draft: AnalyticsEventDraft,
  context: AnalyticsContext,
): AnalyticsEvent | null => parseAnalyticsEvent({ ...draft, ...context });
