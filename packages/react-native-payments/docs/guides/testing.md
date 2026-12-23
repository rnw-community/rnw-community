# Unit testing

Without a linked native binary, `NativePayments` (`src/class/native-payments/native-payments.ts`) falls back to a
`Proxy` that throws `The package 'react-native-payments' doesn't seem to be linked` for any required method call
(`show`, `abort`, `complete`, `canMakePayment`, `hasEnrolledInstrument`) — see
[architecture.md](../architecture.md). Mock `react-native`'s `NativeModules.Payments` so the module resolves to
your own fakes instead of falling through to that proxy:

```ts
import { jest } from '@jest/globals';

jest.mock('react-native', () => ({
    NativeModules: {
        Payments: {
            show: jest.fn(() => Promise.resolve(JSON.stringify({ token: {} }))),
            abort: jest.fn(() => Promise.resolve()),
            canMakePayments: jest.fn(() => Promise.resolve(true)),
            hasEnrolledInstrument: jest.fn(() => Promise.resolve(true)),
            complete: jest.fn(() => Promise.resolve()),
            retry: jest.fn(() => Promise.resolve()),
            setActiveEvents: jest.fn(() => Promise.resolve()),
            updatePaymentDetails: jest.fn(() => Promise.resolve()),
            addListener: jest.fn(),
            removeListeners: jest.fn(),
        },
    },
    Platform: { OS: 'ios', select: (specifics: { default: string }) => specifics.default },
    TurboModuleRegistry: { get: () => null },
    NativeEventEmitter: class {
        addListener() {
            return { remove: () => undefined };
        }
        removeAllListeners() {
            return undefined;
        }
    },
}));
```

This works regardless of architecture: `NativePayments` only reaches for the TurboModule path
(`TurboModuleRegistry.get('Payments')`, plural) when `global.__turboModuleProxy` is set, which a Jest run
normally never sets, so it resolves `NativeModules.Payments` instead — mock that key directly rather than
`TurboModuleRegistry.getEnforcing`, which this package never calls. All ten `Spec` members from
`NativePayments.ts` are stubbed, so `retry()` and event registration do not silently no-op in a test that
exercises them. The `NativeEventEmitter` stub is required as soon as `addListener`/`removeListeners` are
present: `getNativePaymentsEventEmitter()` (`src/util/get-native-payments-event-emitter/`) constructs a real
`new NativeEventEmitter(...)` the moment those two methods are defined, and a fully-replaced `react-native`
module has no real `NativeEventEmitter` export to construct — omitting the stub throws
`NativeEventEmitter is not a constructor` from `PaymentRequest.addEventListener(...)`. If Jest fails with
`The package 'react-native-payments' doesn't seem to be linked`, this mock is the fix — see
[#227](https://github.com/rnw-community/rnw-community/issues/227) and
[troubleshooting.md](./troubleshooting.md).

`show`'s fake resolves to `{ token: {} }` rather than `'{}'` because `PaymentRequest.show()` parses the resolved
string straight into `IosPaymentResponse`/`AndroidPaymentResponse` — `'{}'` has no `token` (iOS) or
`paymentMethodData` (Android) key and rejects with `PaymentsError: Failed parsing PaymentRequest details`.
Replace the fake per test with a payload shaped like `IosPKPayment` (iOS) or `AndroidPaymentData` (Android) once
the assertions need real token/address fields.

## Example apps

- **Expo** — the `App` component of the
  [react-native-payments-example](../../../react-native-payments-example/readme.md) package, running through its
  `apps/expo` target.
- **Bare React Native CLI** — the same `App` component, running through the
  [react-native-payments-example](../../../react-native-payments-example/readme.md) package's `apps/bare` target.

## End-to-end verification

Unit tests cover the JS layer at 100%. On-device, the e2e suite documented in
[react-native-payments-example/e2e/readme.md](../../../react-native-payments-example/e2e/readme.md) runs in CI on iOS
and Android devices leased from the simlock farm: sheet presentation, listener wiring and the `show`/`abort`/`reset`
state transitions. The round trips only a user-driven native sheet dispatches (a picked shipping address or option,
async `updateWith` completion) stay the documented gap that readme describes.

## Native network filtering (iOS)

The PassKit network filtering behind `show()` and `hasEnrolledInstrument()` lives in
`ios/RNPaymentsNetworkOutcome.{h,m}`, a unit that imports only Foundation and PassKit. `Payments.mm` maps its outcome
onto the promise. `native-tests/ios` builds that same source into a plain executable, so no simulator, example app or
provisioned Wallet is involved and no payment is authorized. It needs macOS with Xcode:

```sh
bun run --filter '@rnw-community/react-native-payments' test:ios-native
```

The script compiles the unit twice with `-Werror -Wunguarded-availability-new`:

- **macOS SDK:** `__IPHONE_OS_VERSION_MAX_ALLOWED` is undefined, so this is the build without the iOS 18.4 SDK. Himyan
  and Jaywan are skipped.
- **Mac Catalyst** (`arm64-apple-ios15.0-macabi`): the iOS 18.4 SDK branch is compiled in and `@available(iOS 18.4, *)`
  is checked at run time, so Himyan and Jaywan are kept. The host has to run macOS 15.4 or newer.

A new SDK on an older iOS skips the names the same way the first build does, and a current host cannot reach it. No lane can check the `@available(iOS 18.4, *)` guard around the skipped-recent-network warning flag, because that needs an iOS runtime older than 18.4.

The checks cover available and unavailable Himyan and Jaywan, a mixed list that keeps its order, a non-array request,
non-string entries, unknown names, and a request that starts empty versus one emptied by filtering. For both callers
they assert the outcome: `show()` rejects with `invalid_supported_network` and `hasEnrolledInstrument()` resolves
`false`, never with a fallback card list.

`sh native-tests/ios/run.sh --mutations` proves the checks bite. It turns the skip of Himyan and Jaywan into a rejection
and removes the exhausted-request check in two copies of the unit, and fails unless each copy compiles and fails a check.

The `iOS Native` workflow (`.github/workflows/ios-native.yml`) runs both modes on a macOS runner when `ios/` or
`native-tests/` of this package change.
