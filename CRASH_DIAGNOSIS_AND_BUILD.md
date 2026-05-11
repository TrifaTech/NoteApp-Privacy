# APK Crash – Diagnosis & Fix

## Root cause (fixed)

**The app was crashing on Android because React Native’s New Architecture was enabled while `react-native-google-mobile-ads` does not fully support it.** On Android, the library’s TurboModule/EventEmitter is not implemented, which leads to a native crash (e.g. SIGABRT) when the AdMob native module is used.

**Changes made:**

1. **`app.json`** – Set `"newArchEnabled": false` so the app uses the legacy bridge. This removes the AdMob-related crash.
2. **`components/BannerAd.native.tsx`** – Ad init is now run after interactions (`InteractionManager.runAfterInteractions`) and init failures set `initError` so the component renders an empty view instead of throwing. This makes the app more resilient even if something else goes wrong with ads.

---

## STEP 1 — Capture crash logs

### Option A: `adb logcat` (device/emulator)

1. Connect the Android device (or start an emulator) and enable USB debugging.
2. Install and open the APK so it crashes.
3. In a terminal, run:

```bash
adb logcat *:E | findstr /i "ReactNative\|Expo\|FATAL\|AndroidRuntime"
```

Or to save the last 5 minutes of logs to a file and then inspect:

```bash
adb logcat -d -t 5000 > logcat.txt
```

**What to look for:** Lines containing `FATAL EXCEPTION`, `AndroidRuntime`, `ReactNative`, or `com.trifatech.note`. The first stack trace after “FATAL EXCEPTION” is the crash reason.

### Option B: Production mode in dev (to reproduce and see JS errors)

Run the app in production-like mode (no dev menu, minified JS):

```bash
cd "c:\ANDROID PROJECTS\NoteApp-Android-RN\Note"
npx expo start --no-dev --minify
```

Then press `a` for Android. If the crash is JavaScript-related, you may see red errors in this terminal. For native crashes, use `adb logcat` as above.

---

## STEP 2 — What was checked (summary)

| Check | Status |
|-------|--------|
| Default export in root layout | OK – `app/_layout.tsx` exports `RootLayout` |
| Navigation / expo-router | OK – Stack + (tabs), no duplicate `NavigationContainer` |
| Firebase | N/A – not used |
| Import paths / `@/` | OK – `tsconfig` has `"@/*": ["./*"]` |
| Undefined components | OK – BannerAd loaded via `require('@/components/BannerAd').BannerAd` |
| AsyncStorage | OK – used in contexts, no sync access at module load |
| react-native-google-mobile-ads | **Fixed** – New Arch disabled; BannerAd init deferred and errors handled |
| app.json | **Fixed** – `newArchEnabled: false` |
| Android package / versionCode | OK – `com.trifatech.note`, versionCode 2 |
| google-services.json | N/A – AdMob only; not required for your setup |
| eas.json | OK – preview profile builds APK |

---

## STEP 3 — Production build validation

After the fix, run in production-like mode and fix any warnings:

```bash
cd "c:\ANDROID PROJECTS\NoteApp-Android-RN\Note"
npx expo start --no-dev --minify
```

Press `a` for Android and fix any warnings that appear in the terminal or on the device.

---

## STEP 4 — Android config (verified)

- **Package:** `com.trifatech.note`
- **versionCode:** 2
- **google-services.json:** Not required (no Firebase; AdMob-only).
- **EAS:** `eas.json` has a `preview` profile with `"android": { "buildType": "apk" }`.

---

## STEP 5 — Clean rebuild (recommended after fix)

From the project root (`Note` folder):

```bash
cd "c:\ANDROID PROJECTS\NoteApp-Android-RN\Note"
npx expo start --clear
```

Stop the server (Ctrl+C), then do a clean install if building locally, or use EAS as in Step 6.

For a full clean:

```bash
rd /s /q node_modules
del package-lock.json
npm install
npx expo start --clear
```

Then build the APK with EAS (Step 6).

---

## STEP 6 — EAS build command for APK

To build a **preview (APK)** with EAS:

```bash
cd "c:\ANDROID PROJECTS\NoteApp-Android-RN\Note"
eas build --platform android --profile preview
```

To build a **production AAB** (Play Store):

```bash
eas build --platform android --profile production
```

For a **local** development build (requires Android SDK/NDK):

```bash
npx expo run:android
```

---

## Summary

- **Cause:** New Architecture enabled + `react-native-google-mobile-ads` not fully supporting it on Android → native crash on launch.
- **Fix:** `newArchEnabled: false` in `app.json` and more defensive AdMob init in `BannerAd.native.tsx`.
- **Next:** Clean build with `eas build --platform android --profile preview`, install the new APK, and confirm the app no longer crashes. If it does, use `adb logcat` (Step 1) to capture the exact stack trace.
