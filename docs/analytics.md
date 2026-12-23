# Analytics and crash reporting

Reliability and adoption signals for the EduGuide client, built around one
rule: **note contents are private by default and never reach analytics.**

The implementation lives in `src/features/analytics/`:

| File | Purpose |
| --- | --- |
| `event-schema.ts` | Typed event catalogue with zod schemas |
| `redaction.ts` | Pure redactor applied before anything leaves the app |
| `client.ts` | Provider-agnostic transport and client |
| `storage.ts` | Persisted opt-out flag (`expo-sqlite/kv-store`) |
| `provider.tsx` | React context, `useAnalytics()` hook and opt-out wiring |

No vendor SDK is installed. The transport interface in `client.ts` is the
adapter seam.

## Event catalogue

Every event is exactly `{ name, occurredAt, appVersion, platform, properties }`.
`occurredAt` is an ISO timestamp, `platform` is `android | ios | web | unknown`,
and `properties` is a strict, per-event allowlist of bounded primitives - never
a free-form object.

| Event | Properties | When |
| --- | --- | --- |
| `app_open` | `coldStart: boolean` | The root layout mounts and the opt-out flag has loaded |
| `sync_failure` | `operation: fetch \| answer_save \| attempt_start \| submit \| local_store`, `reason: offline \| unauthorized \| rejected \| conflict \| unknown` | A practice/attempt sync step fails |
| `exam_save_failure` | `reason` | Saving an examination answer fails |
| `exam_submit_failure` | `reason` | Submitting an examination attempt fails |
| `activation` | `method: sign_in \| session_restore` | Catalogue entry; not wired yet |
| `screen_view` | `screen: bounded slug` | Catalogue entry; not wired yet |
| `error_reported` | `errorType`, `message?`, `handled` | `captureError()` converts a thrown value into this |

Failure rates are measurable by grouping `sync_failure`,
`exam_save_failure` and `exam_submit_failure` on `operation`/`reason`, without
ever identifying a user, a course or a question.

## What is never collected

- Note text, note bodies, titles, or any user-authored content
- Drawings, images, answers or question text
- File names, file paths, imports or exports
- Tokens, passwords, secrets, API keys, session identifiers, authorization headers
- Email addresses, names, account ids or other direct identifiers
- Stack traces, raw error objects, URLs with query strings

## How redaction works

`redactProperties()` runs before schema validation:

1. Keys matching note/text/body/content/file/path/token/password/secret/email/
   auth/session/credential/key/name/... are **dropped, never hashed**.
2. Objects and arrays are dropped entirely. Events are flat, so a nested note
   body or token cannot survive.
3. Strings are scrubbed of URLs, bearer tokens, JWTs, emails, `key=value`
   secrets, long opaque tokens, paths and file names.
4. Strings longer than 120 characters after scrubbing are dropped.
5. Only primitives in the event's allowlist survive; the result is validated
   against the zod schema again, so unknown fields are discarded.

`captureError()` additionally never reads `error.stack`. It reports the error
type and a redacted, bounded message only.

Tests: `src/features/analytics/__tests__/redaction.test.ts`,
`event-schema.test.ts` and `client.test.ts` cover forbidden keys, nested
tokens/note bodies, long strings and a forced error through the pipeline.

## Opt-out

- Analytics is **opt-out**: enabled by default, disabled from
  **Library → Usage analytics**.
- The choice is stored as `eduguide.analytics.opt-out.v1` in
  `expo-sqlite/kv-store` and restored on start. The client starts disabled
  until the stored value is read, so nothing is sent before the preference is
  known.
- Disabling stops all events (including `captureError`) immediately. Nothing
  is queued or back-filled, and no events are sent while disabled.
- Uninstalling the app clears the flag.

## Vendor decision

The client must stay usable where data cannot leave a region (PDPA in
Thailand, and GDPR-style minimisation elsewhere), so the choice is
deliberately deferred:

- **Crash reporting:** Sentry (self-hosted or EU-hosted) or GlitchTip. Both
  offer regional deployment and a `beforeSend` hook for a second redaction
  pass. The `captureException` seam exists for this.
- **Product analytics:** PostHog (self-hosted or EU/regional cloud) or a
  first-party collector implementing `AnalyticsTransport`.
- Any vendor must support self-hosting or a region of our choice, must not
  require content capture, and must be configurable to disable IP storage.

To add one, implement `AnalyticsTransport` in `client.ts`:

```ts
const sentryTransport: AnalyticsTransport = {
  send: (event) => postHog.capture(event.name, event.properties),
  // Optional: raw error for symbolication. Redact before upload.
  captureException: (error, event) => Sentry.captureException(error),
};
```

Then pass it to `<AnalyticsProvider transport={...}>` in `src/app/_layout.tsx`.
The default transport is a no-op; `createConsoleTransport()` is used in
development.

Runtime configuration uses `EXPO_PUBLIC_*` variables only (for example
`EXPO_PUBLIC_ANALYTICS_DSN`). A client key is not a secret by definition, and
no token is read from or written to analytics.

## Known limitations

- No vendor SDK is installed: crash upload, symbolication and native crashes
  are unverified until an adapter exists.
- `activation` and `screen_view` are defined but not emitted yet.
- The opt-out toggle has no unit test in Node because it depends on the native
  key-value store; the storage helpers are lazy-imported so the pure modules
  stay testable.
