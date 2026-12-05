# Startline Expo/React Native mobile application

This is the native athlete app for Startline. It calls the existing Next.js JSON
APIs directly and must not be converted into a WebView wrapper.

## Product direction

- Athlete-first: discovery, event details, auth, registration/payment, activity,
  profile/settings, support and check-in.
- Native interaction patterns with Startline's dark, signal-green visual system.
- Admin stays web-only. Organiser tooling is a later phase.
- Preserve the published app identity: bundle/application ID
  `com.startlineau.app`, URL scheme `com.startlineau.app://`, OAuth callback
  `com.startlineau.app://auth/callback`.
- Production bot checks use the hosted `/mobile/challenge` page. Never bypass a
  server-issued challenge with a client header.

## Startline conventions

- Design tokens and reusable primitives live in `src/theme` and
  `src/components/ui`. Use Chakra Petch for structure and Inter for prose.
- Server state is fetched with TanStack Query through `src/lib/api.ts`.
- Cognito sessions use Amplify with the chunked `expo-secure-store` adapter in
  `src/lib/auth/secure-storage.ts`.
- Public copy uses Australian English and `en-AU` formatting. No emoji; use
  Lucide icons.
- Native API requests pass Cognito tokens through `src/lib/auth/api-auth.ts`.
  Never place server secrets in Expo environment variables.

## Expo guidance

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

Maestro smoke flows live in `maestro/`. They need a local API, Metro, seeded
database and an installed development build. Keep selectors stable with
`testID` on controls that do not have unique accessible text.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Comments

- Treat comments as tech debt. If code needs a comment to explain it, rename,
  restructure, type it or add a test instead.
- Do not add narrative comments or commented-out code.
- Keep comments only for tool directives, licence notices, generated-file
  markers and externally consumed API documentation.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
