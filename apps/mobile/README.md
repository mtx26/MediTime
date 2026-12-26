# MediTime mobile

iPhone and Android application (Expo, expo-router). Data, cache and authentication come from
[`packages/client`](../../packages/client/README.md), texts from `packages/i18n`.

## Layout

| Path | What |
| --- | --- |
| `app/` | Routes only. They have the same names as the pages of the web client, without the language. |
| `src/screens/` | One file per page |
| `src/ui/` | Components, each drawn the way iPhone and Android do |
| `src/theme.ts` | Colours and sizes of both systems, light and dark |

## Run

```sh
cp apps/mobile/.env.example apps/mobile/.env   # then set EXPO_PUBLIC_API_URL
npm run start --workspace=apps/mobile
```

The application uses native modules: it needs a development build (`eas build --profile
development`), not Expo Go. The API must list `meditime://` in `TRUSTED_ORIGINS`.

`npm run web --workspace=apps/mobile` opens it in a browser, to look at screens without a
phone; add that address to `TRUSTED_ORIGINS`. It shows the iPhone look, and the Android one
after `localStorage.look = "android"`. `localStorage.push = "denied"` shows the
screens of a phone that refused notifications. System parts (tab bar, dialogs, camera, notifications)
are replaced or missing there.

## Settings

| Variable | Default | Use |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | required | Address of the API |
| `EXPO_PUBLIC_APPLE_TEAM_ID` | none | Team of the iPhone application; required for `preview` and `production` builds |
| `WEB_HOSTS` | `meditime-app.com` | Sites whose links open the application, comma separated; the first one is where the links people share lead. Each must serve `/.well-known/assetlinks.json`: Android before 12 refuses them all if one does not |
| `EXPO_PUBLIC_CONTACT_EMAIL` | `contact@meditime-app.com` | Where people write for help or to delete their account |
| `GOOGLE_SERVICES_JSON` | `./google-services.json` | Firebase file of the Android application: Expo's push service delivers through it. Without the file the application builds, and receives no notification on Android. An iPhone needs none |

They are read when the application is built. For EAS builds, set them in the EAS environment of
the profile (`development`, `preview` for the `preview` and `apk` profiles, `production`):

```sh
eas env:set preview --name EXPO_PUBLIC_API_URL --value https://meditime.example.org --visibility plaintext
```

## Links

- Sign-in e-mails, password resets and providers come back through `meditime://`, which any
  application of the phone may declare. The address only holds a code, used once, that needs a
  secret kept by the phone that asked (`apps/api/src/app-return.ts`): a link opened on
  another phone does not sign in there.
- Links of the web client open the matching page (`app/+native-intent.tsx`). The paths that do
  are listed in `app.config.js` for Android and in
  `scripts/generate-apple-app-site-association.cjs` for iPhone: keep both lists the same, and
  add only pages that exist here. Links to consult without an account stay in the browser.

## Publishing

The version is the one of the root `package.json`; EAS counts the builds.

| What | Where |
| --- | --- |
| App Store texts, categories and age rating, in nine languages | `store.config.json`, sent with `eas metadata:push` |
| Google Play texts | `fastlane/metadata/android/` |
| What the system says when it asks for the camera or the pictures | `permissions/` |

```sh
eas build --platform ios --profile production      # then: eas submit --platform ios
eas build --platform android --profile production  # then: eas submit --platform android
eas build --platform android --profile apk         # a file to install by hand, for a trial
```

`eas submit` needs the application to exist in App Store Connect and in the Play Console. Google Play
signs the application again with its own key: add its fingerprint to
`apps/web/public/.well-known/assetlinks.json`, or links stop opening the application.

## Retiring old versions

Set `MOBILE_MINIMUM_VERSION` on the [API](../api/README.md): older applications then only
show how to update.
