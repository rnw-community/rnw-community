# iOS (Apple Pay)

Setup, capabilities, and how this package's `PaymentRequest` maps onto PassKit.

## Setup

- Apple Pay [overview](https://developer.apple.com/apple-pay/planning/).
- Create an [Apple developer account](https://developer.apple.com/programs/enroll/).
- Follow [this guide](https://developer.apple.com/library/archive/ApplePay_Guide/Configuration.html) to set up
  Apple Pay in your application.
- [Payment token reference](https://developer.apple.com/documentation/passkit/apple_pay/payment_token_format_reference?language=objc).

### Native setup

No `AppDelegate` changes are needed. The pod links `PassKit` and `Contacts` itself (`s.frameworks` in
`react-native-payments.podspec`), so `pod install` — or `expo prebuild` — is the whole native step.

## Capabilities

- `merchantCapabilities` (`IosPKMerchantCapability`, see [api/ios-payment-method-data.md](../api/ios-payment-method-data.md))
  defaults to 3-D Secure, debit and credit when omitted.
- `supportedCountries` forwards to PassKit's
  [`supportedCountries`](https://developer.apple.com/documentation/passkit/pkpaymentrequest/supportedcountries): the
  sheet only accepts cards issued in the listed uppercase ISO 3166-1 alpha-2 countries. Omitted or empty, every issuer
  country is accepted. The constructor throws a `ConstructorError` for any other entry, and the native module rejects
  `show()` with `invalid_supported_countries` for a non-string or wrong-length entry that still reaches it. The list
  does not change the transaction currency, and `canMakePayment()` and `hasEnrolledInstrument()` ignore it, so a
  device can report an enrolled card that the sheet then excludes. PassKit applies it only in a native binary built
  from this version or later; an over-the-air JavaScript update on an older binary sends the field but does not
  restrict the sheet. The same field sets Google Pay's `allowedIssuerCountryCodes` on Android.
- `supportedNetworks` accepts every `SupportedNetworkEnum` member, but Apple Pay introduced some of them after the
  oldest supported iOS version: `girocard` needs iOS 14, `mir` needs iOS 14.5, `dankort` needs iOS 15.1 and
  `bancontact` needs iOS 16 — each is rejected as an invalid supported network below its minimum iOS version.
  `himyan` and `jaywan` require both the iOS 18.4 SDK and iOS 18.4 or newer. Earlier SDKs or devices skip those
  two networks. If none remain after filtering, `show()` rejects with `invalid_supported_network` instead of
  offering other cards. See [api/supported-network-enum.md](../api/supported-network-enum.md).
- `shippingType` (`Shipping` / `Delivery` / `Pickup`) forwards to `PKShippingType` — `Pickup` maps to
  `PKShippingTypeStorePickup`. See [Known deviations](#known-deviations).
- `couponCode` prefills the coupon code field of the sheet, but the field itself is only rendered when a
  `couponcodechange` listener is registered before `show()`, and only on iOS 15+. See
  [guides/change-events.md](../guides/change-events.md).
- `canMakePayment()` calls PassKit's `canMakePayments` to check device capability independently of the card list.
- `hasEnrolledInstrument()` calls `canMakePaymentsUsingNetworks:` for the requested networks supported by both
  the build SDK and the device's iOS version. It returns `false` when filtering removes every requested network.
  Unknown network names reject with `invalid_supported_network`.
- `retry()` reuses the same `PKPaymentErrorDomain` field-error constructors as
  [Sheet errors](../guides/change-events.md#sheet-errors) to fail the pending authorization and let the user
  correct and resubmit. See [guides/retry.md](../guides/retry.md).

## Known deviations

- **`PaymentShippingOption.selected` is ignored.** PassKit has no preselection support and always shows its
  shipping-method picker with the first option of the array highlighted. Put the option you want preselected
  first in `shippingOptions` instead of relying on `selected`.
- **`shippingType: 'pickup'` maps to `PKShippingTypeStorePickup`.** PassKit also has
  `PKShippingTypeServicePickup`, which has no W3C equivalent and is not exposed by this library.
- **`retry()` supports at most one in-sheet correction pass.** This package's `PaymentRequest` is single-use (see
  [architecture.md](../architecture.md)) and its native bridge resolves the `show()` promise exactly once per
  authorization, so there is no channel left to deliver a second submission to JavaScript. If the user corrects
  the fields and resubmits, this package fails and dismisses the sheet automatically instead of silently hanging
  — see [guides/retry.md](../guides/retry.md).
