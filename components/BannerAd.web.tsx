import React from 'react';
import { View, StyleSheet } from 'react-native';

/**
 * Web stub: no AdMob on web. Keeps layout space without importing native-only code.
 */
export function BannerAd() {
  return <View style={styles.container} />;
}

const styles = StyleSheet.create({
  container: {
    minHeight: 50,
    width: '100%',
    backgroundColor: 'transparent',
  },
});
