# Android release

Android ships as a signed AAB through Google Play. The native project is
generated with Continuous Native Generation; never commit `android/` or `ios/`.

## Store identity

| Field | Value |
| --- | --- |
| Play app name | Startline |
| Package | `com.startlineau.app` |
| Default language | English (Australia), `en-AU` |
| Category | Sports |
| Privacy policy | `https://startlineau.com/privacy` |
| Support | `https://startlineau.com/support` |

The package name is published and must not change. It is also the Android URL
scheme prefix used for OAuth and Stripe redirects.

## One-time accounts

- The Expo organisation owns the EAS project and its credentials. Run
  `npx eas-cli@latest init` to write `extra.eas.projectId` and `owner` into
  `app.json`. Do not generate credentials while the project belongs to a
  personal Expo account.
- Create the Play Console app record for `com.startlineau.app` with the identity
  above. Complete the store listing, content rating, data safety, target
  audience and ads declarations before the first release can be rolled out.
- Create a Google Cloud service account, enable the Google Play Android
  Developer API, and invite the service account in Play Console with permission
  to release to testing tracks. Upload its key to EAS, or point
  `submit.production.android.serviceAccountKeyPath` at a gitignored file. Never
  commit the key.
- Request Google Pay API production access in the Google Pay & Wallet Console
  for `com.startlineau.app`. This is separate from Play app review.
- Configure these EAS environment variables for the `production` environment:
  `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_COGNITO_USER_POOL_ID`,
  `EXPO_PUBLIC_COGNITO_CLIENT_ID`, `EXPO_PUBLIC_COGNITO_DOMAIN`,
  `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`. Only public values belong here.

## Signing

1. Generate or import the upload keystore:

   ```bash
   npx eas-cli@latest credentials --platform android
   ```

2. Download the keystore from EAS and record the keystore alias, store password
   and key password in the team password manager. The keystore is owned by the
   Expo organisation that owns the project.
3. Enrol in Play App Signing in Play Console. Google holds the app signing key;
   the EAS keystore is the upload key.
4. Record both SHA-256 fingerprints. Fingerprints are public and safe to commit;
   keystores and passwords are not.

| Key | SHA-256 | Source |
| --- | --- | --- |
| Upload key | Record after `eas credentials` | `keytool -list -v -keystore <file>` |
| Play app signing key | Record after Play App Signing enrolment | Play Console → Setup → App signing |

Use the Play app signing fingerprint in `assetlinks.json` for Play-installed
builds. Add the upload-key fingerprint only while App Links need to verify on
sideloaded builds.

## App Links

The association file lives in the web repository, not this one:

- Fill `ANDROID_CERT_SHA256` in `startline-web-app/lib/mobile-app.ts` with the
  Play app signing SHA-256, plus the upload key while sideloading.
- Deploy `startline-web-app`. The route is
  `app/.well-known/assetlinks.json/route.ts`.
- Purge any cached copy of `/.well-known/assetlinks.json` at the CDN. A cached
  waitlist HTML response at that path prevents verification for as long as it
  remains cached.

Verify the published file before testing the app:

```bash
curl -sS -D - https://startlineau.com/.well-known/assetlinks.json
```

The response must be `200`, `content-type: application/json`, with no redirect,
and contain `com.startlineau.app` and the correct SHA-256.

On a device with the Play-installed build:

```bash
adb shell pm verify-app-links --re-verify com.startlineau.app
adb shell pm get-app-links com.startlineau.app
adb shell am start -a android.intent.action.VIEW -d "https://startlineau.com/events/<event-id>"
```

`get-app-links` must report `verified` for `startlineau.com`. Test from a cold
start, from Chrome, and while signed out. The declared paths are `/events/*`,
`/activity*` and `/checkin/*`.

## Build and submit

```bash
pnpm install
npx expo prebuild --platform android --clean
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest submit --platform android --profile production
```

The `production` build profile produces an AAB and uses the `production` EAS
environment. The submit profile targets the `internal` track with
`releaseStatus: "draft"`. For the first upload, complete the release in Play
Console under Internal testing → Releases, then share the opt-in link with
testers. Once the app is no longer a Play draft, change `releaseStatus` to
`completed` if automatic rollout is wanted.

### Manifest check

Inspect the merged release manifest from the production build, for example under
`android/app/build/intermediates/merged_manifests/release/`, and confirm:

- `targetSdkVersion` is 36 (the Play requirement from 31 August 2026).
- `compileSdkVersion` is 37 and `minSdkVersion` is 24 from Expo SDK 58.
- The `startlineau.com` intent filter keeps `android:autoVerify="true"`.
- `com.google.android.gms.wallet.api.enabled` is `true`.
- Permissions are limited to what the app needs, with no unexpected dangerous
  permissions.

## Device QA

Payments:

- On a device with Google Wallet and a saved card, pay with Google Pay and with
  a card through PaymentSheet.
- Complete a 3D Secure challenge and confirm the return to
  `com.startlineau.app://stripe-redirect`.
- On a device without Google Pay, confirm PaymentSheet falls back to card entry
  and still completes.

Google Pay in a production build uses the production environment because
`__DEV__` is false. If Wallet Console production access is still pending, test
Google Pay in a development build or add an explicit public test-environment
flag; do not ship Google Pay pointed at the test environment.

Smoke pass:

- Browse and search events, open an event and enter registration.
- Sign in, save and unsave an event, and open Activity.
- Register for a free event and a paid event.
- Open a check-in link and confirm check-in state.
- Open `/events/<id>`, `/activity` and `/checkin/<eventId>?registration=<id>`
  from outside the app.

## Known gaps

- The `/checkin` intent filter also claims the organiser
  `/checkin/<eventId>/<shortCode>` URL, which has no native screen. If an
  organiser QR link opens the app, it needs a hand-off to the browser or a
  narrower path filter.
- The `/events` prefix also claims `/events/<id>/register`. Confirm whether that
  should open the web registration page in the app or the browser.
- Missing production EAS environment variables produce a build that installs but
  cannot reach the API, Cognito or Stripe.
