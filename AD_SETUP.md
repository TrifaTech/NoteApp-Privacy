# Ad Setup (Google Mobile Ads / AdMob) — Final Configuration

This document describes the ad setup, consent (UMP), and Play policy–related configuration.

---

## 1. Dependencies

- **react-native-google-mobile-ads**: `^16.3.x` (Expo-compatible; bumps native Mobile Ads + UMP libraries). Pin in `package.json` as needed after `npm install`.
- **New Architecture**: Disabled in `app.json` (`newArchEnabled: false`) for this project; RNGMA 16.x supports both old and new arch per upstream.

---

## 2. App configuration (`app.json` + `app.config.js` + `.env`)

- **Secrets and IDs** are **not** committed in `app.json`. Copy **`.env.example`** → **`.env`** in the `Note/` folder and set `EXPO_PUBLIC_*` variables (see Expo [environment variables](https://docs.expo.dev/guides/environment-variables/)).
- **`app.config.js`** loads `.env` via `dotenv` and injects AdMob app IDs and `extra.eas.projectId` at config time.
- **Plugins** (under `expo.plugins` in `app.json`, values filled from env):
  - **react-native-google-mobile-ads** with:
    - `androidAppId`: from `EXPO_PUBLIC_ADMOB_ANDROID_APP_ID` (production Android App ID)
    - `iosAppId`: from `EXPO_PUBLIC_ADMOB_IOS_APP_ID` — use a **real** iOS App ID before App Store release
    - **`delayAppMeasurementInit`: `true`** — delays app measurement until after consent / first ad flow, as recommended for EEA users ([EU User Consent](https://docs.page/invertase/react-native-google-mobile-ads/european-user-consent)).
    - **`userTrackingUsageDescription`**: string for App Tracking Transparency when you configure IDFA messaging in AdMob.
  - **expo-build-properties** `android.extraProguardRules`: keeps UMP / consent SDK classes from being stripped in release builds (`-keep class com.google.android.gms.internal.consent_sdk.** { *; }`).
- **Android**: `permissions` includes `com.google.android.gms.permission.AD_ID` (also enforced by the custom plugin below).
- **expo-build-properties**: `compileSdkVersion` / `targetSdkVersion` 35, `buildToolsVersion` `"35.0.0"`, `kotlinVersion` `"2.1.20"`.

---

## 3. Privacy & messaging (Google Play / AdMob)

1. In [AdMob → Privacy & messaging](https://apps.admob.com/v2/privacymessaging), enable and publish **GDPR** (and any other required) messages so the UMP SDK can show a consent form where required.
2. Complete **Google Play** declarations: **Data safety**, **Ads** declaration, and **Advertising ID** where applicable.
3. **Test ads**: `__DEV__` uses `TestIds.BANNER` in `BannerAd.native.tsx`. Production builds use `BANNER_AD_UNIT_ID` from `constants/admob.ts`.

---

## 4. Custom Expo plugin: AD_ID permission (`plugins/withAdIdPermission.js`)

- **Purpose**: Ensures `com.google.android.gms.permission.AD_ID` is in `AndroidManifest.xml` when using the advertising ID on Android 13+.
- **Usage**: Listed in `app.json` as `"./plugins/withAdIdPermission.js"` (prebuild / EAS Build).

---

## 5. Ad unit IDs (`constants/admob.ts`)

- **Banner**: `BANNER_AD_UNIT_ID` comes from **`EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID`** in `.env` (production ad unit uses `/`).
- App IDs (`~`) are injected via **`app.config.js`** from the same `.env` file.

---

## 6. UMP consent + SDK startup (`hooks/useGoogleMobileAdsReady.ts`)

- Calls **`AdsConsent.gatherConsent()`** in parallel with **`startGoogleMobileAdsSdk()`** (same pattern as [Invertase docs](https://docs.page/invertase/react-native-google-mobile-ads/european-user-consent)): gather updated consent while still allowing init when the previous session already allows ads (`canRequestAds`).
- Initializes **`MobileAds`** only when **`AdsConsent.getConsentInfo()`** reports **`canRequestAds`**.
- Uses **`InteractionManager.runAfterInteractions`** so consent/UI work does not block first paint (keeps prior launch-stability goal).

---

## 7. Banner component (native) (`components/BannerAd.native.tsx`)

- Waits for **`useGoogleMobileAdsReady()`** before mounting the native `BannerAd`.
- **Ad unit**: `__DEV__ ? TestIds.BANNER : BANNER_AD_UNIT_ID`.
- **Size**: `BannerAdSize.ANCHORED_ADAPTIVE_BANNER`.
- **`onAdFailedToLoad`**: logs in development only.
- **`AdErrorBoundary`**: isolates native banner render errors.

---

## 8. Banner component (web) (`components/BannerAd.web.tsx`)

- Stub `View` with matching min height so layout stays stable without native AdMob.

---

## 9. Where the banner is shown

- **`app/(tabs)/index.tsx`**: Dynamically `require('@/components/BannerAd').BannerAd` after first paint on native.

---

## 10. Postinstall script (`scripts/postinstall-google-mobile-ads.js`)

Runs after `npm install`. **RNGMA 16.x** already ships Gradle `namespace` and many RN 0.80+ Java/Kotlin fixes; the script remains **idempotent** for older trees or CI caches:

- Namespace injection (skipped if already present).
- Kotlin `currentActivity` / Java consent and banner manager patches when those patterns still appear.

---

## 11. Rebuild requirement

After changing `app.json` plugins (IDs, `delayAppMeasurementInit`, ProGuard rules), run a **new native build** (`expo prebuild` / `eas build` / `expo run:android`), not only `expo start`.
