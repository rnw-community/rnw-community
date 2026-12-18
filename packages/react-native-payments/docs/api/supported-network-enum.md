# `SupportedNetworkEnum`

## What & why

The card networks a `methodData` entry accepts. Reach for it when populating `methodData.data.supportedNetworks`
on either platform.

## How

Accepts the standard networks (`Visa`, `Mastercard`, `Amex`, …) plus several Apple Pay introduced after the
oldest supported iOS version.

| Member       | Minimum iOS version                     | Below minimum  |
| ------------ | --------------------------------------- | -------------- |
| `Girocard`   | iOS 14                                  | Reject request |
| `Mir`        | iOS 14.5 — **deprecated**, see Pitfalls | Reject request |
| `Dankort`    | iOS 15.1                                | Reject request |
| `Bancontact` | iOS 16                                  | Reject request |
| `Himyan`     | iOS 18.4                                | Skip network   |
| `Jaywan`     | iOS 18.4                                | Skip network   |

This package skips `Himyan` and `Jaywan` when the runtime or build SDK predates iOS 18.4. If that removes every
requested network, `hasEnrolledInstrument()` returns `false` and `show()` rejects with `invalid_supported_network`.
No replacement cards are added.

On Android only the networks Google Pay accepts are sent: `Amex`, `Discover`, `Interac`, `Jcb`, `Mastercard` and
`Visa`, plus `Electron`, `Maestro` and `Elo` for Brazilian combo cards. Other members are left out of the Google Pay
request, so one cross-platform `supportedNetworks` list works on both platforms. If a Google Pay `methodData` entry
contains none of those networks, the constructor throws `ConstructorError`.

## Example

```ts
import { SupportedNetworkEnum } from '@rnw-community/react-native-payments';

const supportedNetworks = [SupportedNetworkEnum.Visa, SupportedNetworkEnum.Mastercard];
```

## Pitfalls

[Update exhaustive TypeScript maps and deploy native before JavaScript](payments-config.md#apple-pay-upgrades) when adopting Himyan or Jaywan.

`SupportedNetworkEnum.Mir` is **deprecated**. Apple delisted the network over the sanctions against the issuing
banks, so it resolves on iOS 14.5+ and keeps an existing integration building, but no Mir card can be
provisioned into Apple Pay anymore. It is kept functional instead of being removed so upgrading does not break a
build; do not add it to a new integration.

## References

- [platforms/ios.md](../platforms/ios.md)
