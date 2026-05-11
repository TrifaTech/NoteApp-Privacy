import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BannerAd as GoogleMobileAdsBanner,
  BannerAdSize,
  MobileAds,
} from 'react-native-google-mobile-ads';

import { getBannerAdUnitId } from '@/constants/admob';

let initPromise: Promise<unknown> | null = null;

function ensureInitialized() {
  if (!initPromise) initPromise = MobileAds().initialize();
  return initPromise;
}

export function BannerAd() {
  const [hidden, setHidden] = useState(false);
  const unitId = useMemo(() => getBannerAdUnitId(), []);

  useEffect(() => {
    if (hidden) return;
    void ensureInitialized();
  }, [hidden]);

  if (hidden) return null;

  return (
    <View style={styles.container}>
      <GoogleMobileAdsBanner
        unitId={unitId}
        size={BannerAdSize.BANNER}
        onAdFailedToLoad={() => setHidden(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    minHeight: 50,
    width: '100%',
  },
});
