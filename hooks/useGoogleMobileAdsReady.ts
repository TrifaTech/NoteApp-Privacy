import { useEffect, useState } from 'react';
import { InteractionManager, Platform } from 'react-native';

/**
 * Initializes the Google Mobile Ads SDK after UMP consent (EU/EEA / UK policy).
 * See: https://docs.page/invertase/react-native-google-mobile-ads/european-user-consent
 *
 * Web: no-op (returns false). Native: dynamic require only — avoids loading the module on web.
 */
let sdkInitPromise: Promise<void> | null = null;

function getGmaModule() {
  return require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
}

async function ensureMobileAdsInitialized(): Promise<void> {
  if (!sdkInitPromise) {
    const mobileAds = getGmaModule().default;
    sdkInitPromise = mobileAds()
      .initialize()
      .then(() => undefined);
  }
  await sdkInitPromise;
}

async function startGoogleMobileAdsSdk(setReady: (ready: boolean) => void): Promise<void> {
  try {
    const { AdsConsent } = getGmaModule();
    const { canRequestAds } = await AdsConsent.getConsentInfo();
    if (!canRequestAds) {
      setReady(false);
      return;
    }
    await ensureMobileAdsInitialized();
    setReady(true);
  } catch {
    setReady(false);
  }
}

export function useGoogleMobileAdsReady(): boolean {
  const [adsSdkReady, setAdsSdkReady] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const task = InteractionManager.runAfterInteractions(() => {
      try {
        const { AdsConsent } = getGmaModule();

        // Parallel paths recommended by Google: gather fresh consent while still allowing
        // init when the previous session already allows ads (canRequestAds true).
        void AdsConsent.gatherConsent()
          .then(() => startGoogleMobileAdsSdk(setAdsSdkReady))
          .catch(() => startGoogleMobileAdsSdk(setAdsSdkReady));

        void startGoogleMobileAdsSdk(setAdsSdkReady);
      } catch {
        setAdsSdkReady(false);
      }
    });

    return () => task.cancel();
  }, []);

  return adsSdkReady;
}
