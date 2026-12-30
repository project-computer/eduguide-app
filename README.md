# EduGuide app

The Learning Workspace mobile client: Expo + React Native + TypeScript.

This repository is the **client only**. The backend, database, course content and
examination records stay in the private EduGuide repository. Nothing here should
ever contain backend source, customer data, secrets or unpublished course
material.

## Sideload a build (Android)

Every non-PR run of the `mobile` workflow publishes a debug-signed APK to the
rolling pre-release:

1. Open <https://github.com/project-computer/eduguide-app/releases/tag/mobile-latest>.
2. Download `app-debug.apk`.
3. Allow installs from the browser/file manager you use ("Install unknown apps"),
   then open the APK.

The APK is debug-signed: fine for testing, not for the Play Store.

## Sideload a build (iOS)

Not wired up yet. A device install needs an Apple ID / signing decision and a
macOS build path; see the tracking issue.

## Run locally

```bash
pnpm install
pnpm exec expo start
```

You need a development build or Xcode/Android Studio for native modules; Expo Go
is not the target environment.

### Configuration

The student flows talk to the EduGuide LMS using public runtime configuration
(never commit real values):

- `EXPO_PUBLIC_EDUGUIDE_API_URL` - REST API base including `/api/v1` (sign in,
  home progress, running exams).
- `EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL` - GraphQL endpoint (courses, lessons,
  profile, notifications, assignments, search).

Put them in `.env` (gitignored) or your shell before `pnpm exec expo start`.
Both values must be `https://` URLs in release builds; plain `http://` is only
accepted for local development hosts (`localhost`, `127.0.0.1`, `10.0.2.2`).

### Design system and language

The app mirrors the EduGuide web client (`eduguide/client`) design system:

- **Tokens** - every `:root` / `.dark` token from
  `client/src/styles/globals.css` lives in `src/theme/tokens.ts` (shadcn
  palette, app surface/status tokens, chart palette).
- **Typography** - LINE Seed Sans (the web's `LineSeedEng`/`LineSeedThai`
  faces, converted from the public WOFF files to TTF in `assets/fonts`) is
  loaded with `expo-font` in `src/app/_layout.tsx`; each typography token in
  `src/theme/tokens.ts` names its weight face (`src/theme/fonts.ts`).
- **Components** - `src/components/ui/*` follow the web's shadcn primitives
  (`shared/ui/*`): button variants/sizes, card radius and spacing, badge
  variants, input, progress, page header, empty state and auth layout.
- **Language** - the app is Thai-only like the web client. Locale namespaces
  from `client/src/infra/i18n/locales` are copied to `src/i18n/locales`
  (`app.json` holds strings that only exist in the mobile app) and initialised
  in `src/i18n/config.ts` with `lng: 'th'`. Mobile-only namespaces
  (`app`, `mobileDrawing`, `mobileExam`, `mobileLearn`, `mobileAccount`) cover
  strings that have no web equivalent. User-facing strings go through
  `useTranslation`, never hardcoded.
- **Brand** - the launcher icon uses the Enhance tree mark cut from
  `assets/images/logo-enhance.png` (`icon.png`, adaptive
  foreground/background/monochrome, favicon); the splash screen shows the full
  Enhance logo.
- **Native tab bar** - the bottom tabs' labels also use LINE Seed Sans: the
  faces are embedded natively through the `expo-font` config plugin in
  `app.json` (Android resolves the native tab bar font from
  `assets/fonts/`) and `src/components/app-tabs.tsx` sets `labelStyle` to the
  same families.

## Student features

The student-facing web client is ported to Expo Router routes:

- **Account** - sign in, register, forgot/reset password, profile shortcuts.
- **Learning** - home, courses, course structure, lessons, search,
  notifications, assignments, progress dashboard, certificates, course catalog
  with self-enroll.
- **Exams / practice** - exam hub (`/examinations`), paper/touch-board exam
  answering (`/exam/[quizId]`) with handwriting sync, autosave, timer,
  position picker and submit confirmation; result/review with handwriting
  viewer (`/exam/result/[attemptId]`), history (`/exam/history/[quizId]`),
  mock, starred and mixed exams, true/false quiz (`/quiz/tf/[quizId]`),
  practice hub (`/practice`).
- **Homework** - homework hub (`/homework/[quizId]`) and homework sets
  (`/homework-set/[setId]`) with chunk practice, review and round results.
- **Touch board** (`src/features/drawing`) - finger drawing/erasing, two-finger
  pinch/pan, CMYK ink slots, undo/redo, page document sync to the LMS
  handwriting API and a read-only handwriting viewer.

## Architecture and production plan

See [`docs/architecture-and-production-plan.md`](docs/architecture-and-production-plan.md)
for the local storage model, database bottlenecks and backup/recovery plan,
the production risk register, and the phased rollout plan.

## Tests

```bash
pnpm exec tsc --noEmit     # typecheck
pnpm test                  # Node unit tests (node --test + tsx)
pnpm test:component        # jest-expo component tests
```

## CI

`.github/workflows/mobile.yml` runs on a public repository:

- **check** - `pnpm install --frozen-lockfile`, TypeScript, unit and component
  tests.
- **e2e** - Playwright Chromium smoke test with a cached browser install.
- **android** - `expo prebuild` and Gradle with Gradle build-cache. Pull
  requests build the arm64 debug APK only; pushes to `main` and `v*` tags build
  debug + release APKs for `arm64-v8a` and `armeabi-v7a`. APKs are uploaded as
  workflow artifacts.
- **publish** - on `main` and `v*` tags only, downloads the built APKs and
  updates the `mobile-latest` pre-release. It is the only job with
  `contents: write` and is serialized so publishes never cancel each other.

Docs/markdown/e2e-only changes skip the workflow via `paths-ignore`. Set the
repository variables `EXPO_PUBLIC_EDUGUIDE_API_URL` and
`EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL` (Settings -> Secrets and variables ->
Actions -> Variables) so CI-built APKs are pointed at the LMS.

Public visibility exists so the CI minutes are free; publishing a build is not a
promise of support.

## Layout

```
src/app/        expo-router routes
src/components/ shared UI
src/constants/  theme and tokens
src/database/   SQLite client, migrations and schema
src/features/   feature modules (exam, drawing, homework, quiz, ...)
src/utils/      shared helpers
```

## License

The Expo template this project was created from ships the MIT license in
`LICENSE`; the project's own license is still to be decided.
