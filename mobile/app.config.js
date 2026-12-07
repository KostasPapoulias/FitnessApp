/**
 * Two variants of the app, so both can be installed side by side:
 *
 *   SomaTrack      com.kostaspapoulias.somatrack      standalone (Release / APK)
 *   SomaTrack Dev  com.kostaspapoulias.somatrack.dev  loads code from the Mac (Debug)
 *
 * Expo reads app.json first and passes it here as `config`; this file only
 * overrides what differs, plus the EAS Update settings (see RELEASING.md). The variant is picked by the APP_VARIANT env var,
 * which the npm scripts in package.json set for you.
 */
const IS_DEV = process.env.APP_VARIANT === 'development';

const EAS_PROJECT_ID = '1d300025-82c7-4a4a-9a4e-69c2cdffbcb5';

const ID = IS_DEV ? 'com.kostaspapoulias.somatrack.dev' : 'com.kostaspapoulias.somatrack';

module.exports = ({ config }) => ({
  ...config,
  name: IS_DEV ? 'SomaTrack Dev' : 'SomaTrack',
  // Each app needs its own deep-link scheme, or iOS can't tell them apart
  scheme: IS_DEV ? 'somatrack-dev' : 'somatrack',
  ios: { ...config.ios, bundleIdentifier: ID },
  android: { ...config.android, package: ID },

  // EAS Update. The runtime version is a fingerprint (hash) of everything
  // native: an update only reaches builds whose native side matches it, and
  // any native change (new native package, config, SDK) means a new build.
  runtimeVersion: { policy: 'fingerprint' },
  updates: {
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    // Local Release builds aren't made by EAS Build, so they name their update
    // channel here. The Dev variant loads code from Metro and never asks.
    ...(IS_DEV ? {} : { requestHeaders: { 'expo-channel-name': 'preview' } }),
  },
});
