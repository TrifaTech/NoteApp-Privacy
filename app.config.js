// Load .env from project root (do not commit .env). Try config dir first, then cwd (e.g. when run from parent folder).
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });

const appJson = require('./app.json');

/** EAS project UUID (expo.dev → Project settings). Used when env is unset on CI. */
const DEFAULT_EAS_PROJECT_ID = '30efa6c2-53c6-4d16-8c51-4200f4c11eda';

const AD_ID_PERMISSION = 'com.google.android.gms.permission.AD_ID';

/** NoteApp production Android AdMob App ID (Play Store). */
const NOTE_PROD_ANDROID_APP_ID = 'ca-app-pub-6933936388021555~2147930699';

/** Google official sample App IDs — only used when EXPO_PUBLIC_USE_TEST_ADS=true (preview/internal). */
const SAMPLE_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
const SAMPLE_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458002511';

const useTestBannerAds = process.env.EXPO_PUBLIC_USE_TEST_ADS === 'true';

const androidAppId = useTestBannerAds
  ? SAMPLE_ANDROID_APP_ID
  : process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || NOTE_PROD_ANDROID_APP_ID;

// iOS: real ID from env when not in test mode; fall back to Android App ID only if unset (replace with your iOS AdMob App ID before App Store).
const iosAppId = useTestBannerAds
  ? SAMPLE_IOS_APP_ID
  : process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID ||
    process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID ||
    NOTE_PROD_ANDROID_APP_ID;

module.exports = {
  expo: {
    ...appJson.expo,
    android: {
      ...(appJson.expo.android ?? {}),
      // Ensure AD_ID is always present in generated AndroidManifest for Play (targetSdk 33+).
      permissions: Array.from(
        new Set([...(appJson.expo.android?.permissions ?? []), AD_ID_PERMISSION])
      ),
    },
    plugins: [
      ...(appJson.expo.plugins ?? []),
      [
        'react-native-google-mobile-ads',
        {
          androidAppId,
          iosAppId,
          delayAppMeasurementInit: true,
          userTrackingUsageDescription:
            'This identifier may be used to deliver more relevant ads.',
        },
      ],
      // Must be the LAST Android plugin so the AD_ID permission cannot be
      // stripped from the merged manifest by any downstream mod. See
      // ./plugins/withAdIdPermission.js for the full rationale.
      './plugins/withAdIdPermission.js',
    ],
    extra: {
      ...(appJson.expo.extra ?? {}),
      eas: {
        ...((appJson.expo.extra && appJson.expo.extra.eas) || {}),
        projectId:
          process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
          (appJson.expo.extra &&
            appJson.expo.extra.eas &&
            appJson.expo.extra.eas.projectId) ||
          DEFAULT_EAS_PROJECT_ID,
      },
      // OpenMarketNG pattern: control test banner usage in runtime via expo extra.
      useTestBannerAds,
    },
  },
};
