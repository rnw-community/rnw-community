# Install

Install the package with your package manager, e.g.:

```bash
npm install @rnw-community/react-native-payments
```

Autolinking picks up the TurboModule on both architectures — no manual `react-native link` step.

For Jaywan and Himyan, build with Xcode 16.3 or later (iOS 18.4 SDK or newer) and deploy the native app
before sending a JavaScript update that uses these networks. This includes apps that take the default network
list from [`resolvePaymentsConfig`](../api/payments-config.md).

Before writing any code, complete the one-time platform setup for every platform you target:

- [iOS quickstart](./quickstart-ios.md) — Apple developer account, merchant ID, `pod install`.
- [Android quickstart](./quickstart-android.md) — Google developer account, `play-services-wallet` dependency, test-card allowlist.
- [Expo quickstart](./quickstart-expo.md) — the `app.plugin` entry plus `expo prebuild --clean`.

In a bare React Native app, declare the merchant identifier(s), card networks and Google Pay environment once in a
[`payments.config.ts`](../api/payments-config.md) and let the [setup doctor](../guides/setup-doctor.md) write the
iOS entitlement and the Android manifest meta-data:

```bash
npx rnw-payments doctor --fix
```

Then ship a payment sheet by following the [readme quickstart](../../readme.md#quickstart) or the full
[`PaymentRequest` API reference](../api/payment-request.md).
