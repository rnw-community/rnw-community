# Expo quickstart

This package links native code (PassKit on iOS, the Google Pay API on Android), so it cannot run inside
**Expo Go**. It requires an Expo [custom build](https://docs.expo.dev/custom-builds/get-started/) (a.k.a.
development build / `expo-dev-client`). See [Platforms — Expo](../platforms/expo.md) for the full plugin
options reference.

1. Add the `@rnw-community/react-native-payments` plugin to your `app.config.js`:

```js
export default {
    plugins: [
        ...[
            '@rnw-community/react-native-payments/app.plugin',
            {
                merchantIdentifier: 'merchant.react-native-payments',
            },
        ],
    ],
};
```

2. Prebuild your project:

```bash
npx expo prebuild --clean
```

Building the package before prebuild is required for local/monorepo consumers: `expo prebuild` resolves
`@rnw-community/react-native-payments/app.plugin` through the package's `exports` map, which only points at
`dist` — run `bun run build` (or your workspace's build step) for this package before `expo prebuild` if you are
linking it locally rather than installing it from npm.

See [Platforms — Expo](../platforms/expo.md#plugin-options-reference) for every plugin option
(`merchantIdentifier`, `supportedNetworks`, `googlePayEnvironment`).

To keep the native setup and the runtime method data in sync, list the plugin without options and declare them once in
a `payments.config.ts` at the app root instead — see [api/payments-config.md](../api/payments-config.md):

```js
export default {
    plugins: ['@rnw-community/react-native-payments/app.plugin'],
};
```

3. Pick your gateway: the [gateway recipes](../guides/gateways/index.md) give each payment service provider's
   Google Pay `gatewayConfig`, its Apple Pay certificate setup for the `merchantIdentifier` above, and the server
   call that charges the token.
