# Startline Mobile

Native iOS and Android app for Startline, built with Expo and React Native.

The app is an athlete-first client for the existing Startline web platform. It
talks to the Next.js API rather than embedding the website in a WebView.

## Requirements

- Node.js 20+
- pnpm
- Xcode and/or Android Studio for local native builds
- Startline web app running locally on port 3000, or a staging API URL

## Setup

```bash
pnpm install
cp .env.example .env.local
pnpm start
```

The app derives the local API host from the Expo development server, so a
physical device can reach the web app running on the development machine.
Override it with `EXPO_PUBLIC_API_URL` if needed.

Native modules such as Stripe require a development build. Build and run it
locally; a cloud build service is not required:

```bash
pnpm ios
pnpm android
```

`pnpm start` serves the JavaScript bundle to the installed development build.
Values in `.env.local` are inlined at bundle time, so restart Metro after
changing them. Use the staging Cognito pool, client and domain for local work;
the production values belong only in a production build. Copy the staging
environment's `NEXT_PUBLIC_COGNITO_USER_POOL_ID`, `_CLIENT_ID`, `_DOMAIN` and
`NEXT_PUBLIC_SOCIAL_SIGN_IN` into `.env.local` under the matching
`EXPO_PUBLIC_` names.

A remote build service can also compile the app, but local builds keep the
simulator, Metro and the native debugger on the same machine.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
npx expo-doctor
```

## Simulator smoke tests

The Maestro flows in `maestro/` cover event browsing, event detail, entry into
registration, sign-in and the athlete profile. They require the local API, Metro,
a seeded development database and an installed development build.

```bash
export PATH="$PATH:$HOME/.maestro/bin"
maestro --device <simulator-udid> test maestro/athlete-browse.yaml
maestro --device <simulator-udid> test maestro/athlete-auth.yaml
```

The auth flow defaults to the shared seed athlete
`sarah.mitchell@startline.test` / `Password123!`; override `SEED_EMAIL` and
`SEED_PASSWORD` with `-e` for another development account.

Deep links can be exercised with the app scheme. Replace `EVENT_ID` with a
seeded event:

```bash
maestro --device <simulator-udid> test -e EVENT_ID=<event-id> maestro/athlete-deeplinks.yaml
# or directly:
xcrun simctl openurl booted "com.startlineau.app://checkin/<event-id>"
adb shell am start -W -a android.intent.action.VIEW \
  -d "com.startlineau.app://checkin/<event-id>" com.startlineau.app
```

HTTPS links (`https://startlineau.com/events/...`) need the association files
and signed builds covered by issues #2 and #3.

Unsigned Simulator builds cannot access the Keychain. In development only,
SecureStore falls back to in-memory token storage so sign-in can be tested; the
fallback is never used in a production build. If a signed build logs
`SecureStore is unavailable`, the session cannot be persisted — check the
signing setup rather than shipping that build.

## Sessions and social sign-in

Google and Apple sign-in run in the system browser, because Google refuses
OAuth inside embedded webviews. Cognito returns the authorization code to
`com.startlineau.app://auth/callback`.

- The PKCE verifier, OAuth state and intended destination are kept in
  SecureStore for 15 minutes. If the operating system kills the app while the
  browser is open, `/auth/callback` finishes the exchange on relaunch instead
  of abandoning the sign-in.
- Tokens are stored with Amplify's chunked SecureStore adapter. Refreshing on
  relaunch uses the stored refresh token against the user pool; no Cognito
  session secret lives in the app.
- Signing out of a social session also opens Cognito's hosted `/logout`
  endpoint so the next sign-in asks which account to use. The app returns
  through `com.startlineau.app://auth/sign-out`, which must be allow-listed in
  the app client's `logout_urls`.
- When the API rejects a token with `401`, the app clears the unusable session
  and protected screens fall back to their signed-out state. A failed token
  refresh does the same, but only for errors that cannot be retried.

## Backend integration

The app calls the existing Next.js APIs. Signed-in requests send the Cognito
access token as `Authorization: Bearer …` and the ID token as `X-Id-Token`.
The matching backend change lives on the `feat/mobile-native-auth` branch of
`startline-web-app`; it verifies both tokens and preserves the existing web
cookie authentication.

Production bot protection uses the hosted challenge at
`/mobile/challenge`. When an API returns `BOT_CHECK_REQUIRED` or
`BOT_CHECK_FAILED`, the app opens that page in the system browser and retries
with the returned Turnstile token. Staging and local development intentionally
fail open on the server.

Stripe payments use PaymentSheet and the existing `/api/checkout` PaymentIntent.
Paid registrations are still created by the web Stripe webhook, so the app shows
“payment received / entry being confirmed” until the server confirms the entry.

## App identity

- Bundle/application ID: `com.startlineau.app`
- URL scheme: `com.startlineau.app://`
- OAuth callback: `com.startlineau.app://auth/callback`
- Universal links: `https://startlineau.com/events/*`, `/activity` and
  `/checkin/*`, on both `startlineau.com` and `www.startlineau.com`

Apple Team ID, Android signing fingerprints and store credentials are not
committed. They must be configured before an association file or store build is
published.

The website serves the matching association file. iOS only fetches
`/.well-known/apple-app-site-association` when the app is installed or updated,
so a fresh install is needed after the file or its paths change.

## iOS release

EAS build profiles map to the same-named EAS environments. The `production`
profile also increments the build number remotely. The project is linked to
`@startlineau/startline`.

```bash
pnpm dlx eas-cli@latest build --platform ios --profile production
pnpm dlx eas-cli@latest submit --platform ios --profile production
```

`preview` produces an internal build for staging checks. The production binary
must use the production API origin.

## Android release

Android ships as a signed AAB through Google Play. The native project is
generated with Continuous Native Generation; never commit `android/`.

The release runbook lives in [docs/android-release.md](docs/android-release.md).
It covers the Play Console record, EAS upload keystore ownership and backups,
Play App Signing fingerprints, the assetlinks file in `startline-web-app`, App
Links verification and the internal-testing device pass.

## Runtime configuration

Only public configuration belongs in Expo environment variables. Cognito client
secrets, Stripe secret keys and all other credentials stay on the server.

See `.env.example` for supported values.
