# Architecture, data durability and production rollout plan

This document records the current mobile architecture, the local database
bottlenecks and fixes, the target storage/backup design, the production risk
register, and the incremental rollout plan. The backend lives in the private
EduGuide repository; backend items below are requirements to coordinate with
that service, not code in this client.

## 1. Current architecture

```
src/app/            expo-router screens (tabs + stack)
src/features/       auth, courses, exam, drawing, homework, homework-set,
                    practice, quiz, catalog, achievements, progress, analytics
src/components/ui/  shadcn-style primitives + theme tokens
src/i18n/           25 Thai-only namespaces (web namespaces copied verbatim)
src/database/       expo-sqlite: eduguide.db (SQLite + WAL)
expo-sqlite/kv-store  key/value store (separate SQLite database)
expo-secure-store   session token + user snapshot
```

Runtime configuration is public and baked into the bundle at build time:
`EXPO_PUBLIC_EDUGUIDE_API_URL` (REST) and `EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL`
(GraphQL). Both must be HTTPS outside local development; release builds
reject cleartext traffic (`usesCleartextTraffic=false`) and invalid schemes.

### Local data inventory

| Data | Store | Key / table | Retention |
| --- | --- | --- | --- |
| Practice attempts / answers | `eduguide.db` | `practice_attempts`, `practice_answers` | currently unbounded |
| Legacy workspace + exam tables | `eduguide.db` | v1/v3 migrations, no live readers | deprecated |
| Unsaved exam answers | kv-store | `eduguide:unsaved-answers:<student>:<attempt>` | 7 days |
| Handwriting backup pages | kv-store | `eduguide.drawing.unsent.v1:<scope>:<questionId>` | 7 days |
| True/false rounds | kv-store (sync API) | `eduguide:true-false-round:<student>:<quiz>` | 7 days |
| Ink colour slots | kv-store | ink slots key | until changed |
| Analytics preference | kv-store | analytics key | until changed |
| Session | SecureStore | `eduguide.session.v1` | token lifetime |

## 2. Bottlenecks fixed in this pass

| Issue | Fix |
| --- | --- |
| `openAppDatabase()` reopened SQLite, re-ran pragmas and migrations on every practice answer | Module-level singleton promise, retried only after failure; PRAGMAs now include `journal_mode=WAL`, `synchronous=NORMAL`, `busy_timeout=5000`, `foreign_keys=ON` |
| Handwriting backup rewrote every page of an attempt on every save and ack | One kv key per page (`unsentPageKey`), O(1) write/remove, lazy migration of legacy per-attempt array blobs, expired keys swept on read |
| Unsaved-answer writer scanned every key on every answer tap | Sweep runs once per writer session; reads still filter expired rows |
| Exam countdown re-rendered the paper and all strokes every second | Workspace uses a deadline watcher (`useExamDeadline`) that schedules one timeout; only the leaf `ExamClock` ticks each second |
| Practice double-taps could race local upserts/acks out of order | Per-question serialized send queue; 401 paths record failure state and reset loading/submitting |
| Quiz restart left the old finished round persisted (duplicate submit on reopen) | `restart()` forgets the previous stored round before starting a new one |
| Exam autosave could flush with a revoked token after sign-out; instances could leak across accounts | Autosave reads the current token from a ref; running instances are keyed by owner + attempt and closed per attempt |
| Homework optimistic rollback could clobber a newer edit | Per-index revision guard on success/failure; server overlay skipped while saves are in flight |
| `Paper`/`PaperDesk` re-rendered on unrelated parent state | Both are `memo`ized with stable callbacks from `PaperDesk` |
| Exam result review list did an O(n²) `findIndex` per row | Question-id → index map |
| Per-card home countdown kept ticking at zero | Interval clears as soon as the deadline is reached |
| Five font weights loaded while three were unused | Only Regular + Bold are loaded/embedded; unused TTFs removed |
| Mutations ignored 401 expiry | Assignments, notifications, profile and catalog enrollment now call `expireSession()` on 401 |

## 3. Target local-storage architecture

SQLite (`eduguide.db`) becomes the single source of truth for durable local
state; kv-store remains only for tiny preferences until migrated.

Planned schema (migration v4, non-destructive, forward-only):

```sql
-- Outbox for work that must survive restart and reach the LMS in order
CREATE TABLE outbox (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  kind TEXT NOT NULL,             -- 'exam_answer' | 'practice_answer' | 'quiz_round'
  scope_id TEXT NOT NULL,         -- attemptId / quizId
  item_id TEXT NOT NULL,          -- questionId ('' for scopes without one)
  payload_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | sent | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (account_id, kind, scope_id, item_id)
);
CREATE INDEX outbox_pending_idx ON outbox (account_id, status, updated_at);

CREATE TABLE handwriting_pages (
  attempt_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  own_revisions_json TEXT NOT NULL,
  stamp TEXT NOT NULL,
  document_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, question_id)
);
CREATE INDEX handwriting_pages_updated_idx ON handwriting_pages (updated_at);
```

Rules:
- Every row carries `account_id` (directly or through its parent foreign key).
- Writes go through one repository per aggregate; UI never calls kv-store or
  SQL directly.
- Outbox writes are serialized per `(account_id, kind, scope_id, item_id)` and
  carry a monotonically increasing `revision`; acknowledgements only clear a
  row when the revision still matches.
- Retention job on launch/background: delete expired handwriting/outbox rows
  (>7 days), delete completed practice attempts older than the course policy,
  `PRAGMA wal_checkpoint(TRUNCATE)` and run `VACUUM` at most monthly.
- Sign-out (explicit user action) clears account-scoped local rows and kv keys
  after confirmation; token removal from SecureStore stays immediate.
- Legacy v1/v3 tables (`workspaces`, `folders`, `notebooks`, `sections`,
  `pages`, `examination_attempts`, `examination_answers`) have no live
  readers and should be dropped in a later migration once the backup/export
  path exists.

### Backup and recovery

Device-local:
1. **Integrity on open** — run `PRAGMA quick_check`; on failure rename the
   database plus `-wal`/`-shm` to `eduguide.db.corrupt-<timestamp>`, recreate
   the schema, keep the corrupt file for diagnostics and emit a redacted
   analytics event.
2. **Explicit export/import** — "Export my pending work" produces JSON
   containing pending practice attempts, unsaved exam answers and handwriting
   backup pages; import validates and merges by revision. This covers the
   `allowBackup=false` policy without cloud backups of student answers.
3. **Write ordering** — local pending write happens before every network
   mutation; server acknowledgement is the only thing that marks it saved.
   Server remains authoritative for grading and final results.
4. **Restore drill** — an automated test restores an exported JSON bundle
   into a fresh SQLite file and asserts pending rows replay once.

Backend (coordinate with the EduGuide server repo):
- PostgreSQL point-in-time recovery: daily base backup + continuous WAL
  archive, restore drill quarterly; RPO ≤ 15 min, RTO ≤ 1 h for production.
- Object storage versioning/lifecycle for handwriting and solution uploads.
- Idempotency keys on answer autosave, submit and round submission endpoints
  (client retries currently rely on 409/status handling).
- Redis/session store: server-side logout/revocation and refresh-token
  rotation; the client currently stores only the access token and drops
  `refreshToken`.
- Observability: structured request logs with request IDs, latency/error
  SLOs, DB slow-query log, connection-pool saturation alerts, backup success
  alerts.

## 4. Production risk register

| Risk | Impact | Status / mitigation |
| --- | --- | --- |
| Release APK signed with the public debug keystore | High — anyone can sign an "update" | **Open** — create a release keystore, store in GitHub Secrets/EAS credentials, sign `assembleRelease`; until then keep `mobile-latest` marked as debug-signed |
| CI-built APKs lack API URLs unless repo variables are set | High — app opens but every API call reports "not configured" | **Mitigated in workflow** — reads `vars.EXPO_PUBLIC_EDUGUIDE_API_URL` / `_GRAPHQL_URL`; **action needed**: set the two repository variables |
| Cleartext HTTP accepted | High — token/password interception | **Fixed** — `usesCleartextTraffic=false`, HTTPS-only runtime config and external-link guard (localhost/10.0.2.2 only in dev) |
| Local backups of student answers via Android cloud backup | Medium — privacy | **Fixed** — `allowBackup=false`, `SYSTEM_ALERT_WINDOW` blocked |
| Password-reset token in custom-scheme query string | Medium — token interception by another app | **Open** — needs backend one-time code + verified https App Links; client strips nothing yet |
| Web auth fails because SecureStore has no web implementation | Medium — web build sign-in broken | **Open** — web is not the shipping target; add `session.web.ts` or disable web auth explicitly |
| No token refresh / server-side logout | Medium — users signed out on expiry; stolen token valid until expiry | **Open** — depends on backend logout/refresh endpoints |
| Practice/outbox data grows forever; legacy tables remain | Medium — storage growth, confusing schema | **Partly mitigated** — singleton/pragmas/serialized writes; migration v4 + retention in plan |
| Quiz round sync storage on JS thread | Low–Medium — jank on low-end devices | **Open** — move to async repository/outbox (plan §3) |
| Unbounded quiz retry loop while offline | Low — battery/network churn | **Open** — cap attempts and pause when backgrounded |
| `as never` typed-route casts hide broken links | Low — runtime navigation errors | **Open** — generate typed routes before `tsc` and remove casts |
| No crash reporting / production telemetry | Medium — blind to regressions | **Open** — add Sentry or equivalent with PII redaction; analytics transport is currently no-op |
| CI builds Android with `--no-daemon` and caching added, still ~long first run | Low — slower feedback | **Improved** — Gradle cache, 2 ABIs, PR debug-only, path filters, scoped publish job |
| Release workflow publishes only from `main`/tags and serializes publish | Low — accidental overwrite | **Fixed** — dedicated `publish` job, `contents: write` only there; PRs read-only |

## 5. Incremental delivery plan

Each phase is shippable on its own; nothing in a later phase requires a
destructive migration.

**Phase 0 — this pass (done in repo)**
- Remove dead legacy features/locales/dependencies; harden network, backup and
  CI permissions; optimize timer/paper/storage hot paths; add URL tests.

**Phase 1 — release readiness (next, no backend changes)**
1. Set repository variables `EXPO_PUBLIC_EDUGUIDE_API_URL` and
   `EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL` (HTTPS).
2. Generate a release keystore, add `ANDROID_KEYSTORE_BASE64`,
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`
   GitHub secrets and a Gradle signing step; verify `apksigner verify`.
3. Add crash reporting + release health dashboards with redaction.
4. Add quick_check/corrupt-file recovery and JSON export/import.
5. Roll out to internal testers via `mobile-latest`; go/no-go checks:
   clean install, sign-in, paper exam draw/save/submit/result, offline resume,
   upgrade from previous APK keeps session + pending answers.

**Phase 2 — durable storage v2**
1. Migration v4: `outbox` + `handwriting_pages` tables and repositories.
2. Move handwriting backup, unsaved answers and quiz rounds off kv-store;
   remove synchronous storage writes from tap handlers.
3. Add retention job, `wal_checkpoint`, monthly `VACUUM`, sign-out cleanup.
4. Restore drill test + export/import test in Node test suite.
5. Ship behind a local feature flag/default-on in a beta build; keep v3 read
   path for one release.

**Phase 3 — backend coordination**
1. One-time reset code + verified App Links.
2. Refresh-token rotation and server logout; multi-device session list.
3. Idempotency keys on autosave/submit/round endpoints; rate limits.
4. PITR backup drills and observability alerts on the LMS.
5. Canary cohort → 25% → 100% with latency/error dashboards; rollback by
   re-pinning the previous release artifact.

**Phase 4 — scale & polish**
- List virtualization for result/starred/notifications, lazy handwriting page
  parsing, notification list patching without full reload.
- Generate router types in CI, remove `as never` casts, add ESLint.
- Evaluate EAS Build for signing/build simplicity.
- Review retention/analytics policy with the privacy owner.

## 6. Verification commands

```bash
pnpm exec tsc --noEmit
pnpm test
pnpm test:component
```

The existing CI workflow runs the same checks plus Playwright E2E and the
Android build/publish pipeline.
