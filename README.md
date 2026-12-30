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

Put them in `.env` or your shell before `pnpm exec expo start`.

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
  in `src/i18n/config.ts` with `lng: 'th'`. User-facing strings go through
  `useTranslation`, never hardcoded.

## CI

`.github/workflows/mobile.yml` runs on a public repository:

- **check** - `pnpm install --frozen-lockfile`, TypeScript, tests.
- **android** - `expo prebuild`, Gradle `assembleDebug`, APK artifact and the
  `mobile-latest` release upload.

Public visibility exists so the CI minutes are free; publishing a build is not a
promise of support.

## Layout

```
src/app/        expo-router routes
src/components/ shared UI
src/constants/  theme and tokens
src/database/   SQLite client, migrations and schema
src/features/   feature modules (workspace repositories first)
src/utils/      shared helpers
```

## License

The Expo template this project was created from ships the MIT license in
`LICENSE`; the project's own license is still to be decided.
