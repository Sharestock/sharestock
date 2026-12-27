# Sharestock for Android and iOS

Send memecoins and stocks on Solana with one link, from your phone.

Sharestock is a React Native (Expo) app for [sharestock.app](https://sharestock.app). A sender swaps SOL into a listed memecoin or tokenized stock via Jupiter, the tokens sit in a fresh gift keypair, and a private claim link lets the recipient claim gaslessly. Sharestock pays the network fee through a relayer.

The app embeds a self-custodied wallet: the private key is generated on the device, stored in the system keystore, and never leaves it.

## Development

```bash
npm install
npx expo start
```

## Build the Android APK locally

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
# APK lands in android/app/build/outputs/apk/release/
```

Requires JDK 17 and the Android SDK (`ANDROID_HOME`).

## Structure

- `src/app` - screens (expo-router): onboarding, tabs (home, send, activity, profile), claim modal
- `src/lib` - chain config, Jupiter routing and quoting, wallet, relayer client, storage
- `src/components` - shared UI, the logo mark, stock logos
