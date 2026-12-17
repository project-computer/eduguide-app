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
