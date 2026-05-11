/**
 * Expo config plugin: guarantee `com.google.android.gms.permission.AD_ID`
 * is present in the merged AndroidManifest.xml.
 *
 * Why this exists:
 * - Google Play (targetSdk 33+) requires this permission whenever the app
 *   declares advertising ID usage in the Data Safety form.
 * - `react-native-google-mobile-ads` does NOT add this permission itself
 *   (its bundled AAR manifest only declares INTERNET / WAKE_LOCK /
 *   ACCESS_NETWORK_STATE), and the `android.permissions` array in
 *   `app.json` / `app.config.js` can be dropped during prebuild's mod
 *   chain in some Expo SDK / plugin combinations, leading to:
 *     "A manifest file in one of your active artifacts doesn't include
 *      the com.google.android.gms.permission.AD_ID permission."
 *
 * This plugin runs `withAndroidManifest` and inserts the permission
 * directly into the manifest's `<uses-permission>` list. Register it
 * AFTER every other Android plugin in `app.config.js` so nothing
 * downstream can remove it.
 */

const { withAndroidManifest } = require('@expo/config-plugins');

const AD_ID_PERMISSION = 'com.google.android.gms.permission.AD_ID';

const withAdIdPermission = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];

    const alreadyPresent = manifest['uses-permission'].some(
      (perm) => perm && perm.$ && perm.$['android:name'] === AD_ID_PERMISSION
    );

    if (!alreadyPresent) {
      manifest['uses-permission'].push({
        $: { 'android:name': AD_ID_PERMISSION },
      });
    }

    return config;
  });
};

module.exports = withAdIdPermission;
