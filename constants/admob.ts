import Constants from 'expo-constants';

/**
 * Central AdMob runtime config.
 *
 * - **Production** (`EXPO_PUBLIC_USE_TEST_ADS` not true, e.g. EAS `production`): real NoteApp banner unit only.
 * - **Internal / preview** (`EXPO_PUBLIC_USE_TEST_ADS=true` or `__DEV__`): Google `TestIds.BANNER` only (no production unit in source).
 */

/** NoteApp production banner ad unit (Play Store). */
const NOTE_PROD_BANNER_AD_UNIT_ID = 'ca-app-pub-6933936388021555/8154790056';

function getExtraBool(key: string): boolean {
  const extra = Constants.expoConfig?.extra as Record<string, unknown> | undefined;
  return extra?.[key] === true;
}

export const USE_TEST_BANNER_ADS = __DEV__ || getExtraBool('useTestBannerAds');

export const PROD_BANNER_AD_UNIT_ID =
  process.env.EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID?.trim() || NOTE_PROD_BANNER_AD_UNIT_ID;

/**
 * Banner unit for `BannerAd.native.tsx`.
 * Production builds use the real unit only (no hardcoded Google sample ca-app-pub-394… strings).
 */
export function getBannerAdUnitId(): string {
  if (USE_TEST_BANNER_ADS) {
    const { TestIds } = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
    return TestIds.BANNER;
  }
  return PROD_BANNER_AD_UNIT_ID;
}
