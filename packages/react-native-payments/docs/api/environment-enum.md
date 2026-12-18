# `EnvironmentEnum`

## What & why

Selects the Google Pay environment for a payment, and the `googlePayEnvironment` Expo plugin option. Reach for
it when setting `methodData.data.environment` on the Android entry, or when configuring the Expo plugin.

## How

| Member       | Runtime value  | Meaning                                                                                                                               |
| ------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `TEST`       | `'TEST'`       | Google Pay's test environment. Both `canMakePayment()` and `hasEnrolledInstrument()` use the environment selected in the method data. |
| `PRODUCTION` | `'PRODUCTION'` | Google Pay's production environment — the default for the Expo plugin's `googlePayEnvironment` option.                                |

## Example

```ts
import { EnvironmentEnum, PaymentMethodNameEnum } from '@rnw-community/react-native-payments';

const methodData = [
    {
        supportedMethods: PaymentMethodNameEnum.AndroidPay,
        data: { environment: EnvironmentEnum.TEST, supportedNetworks: [], countryCode: 'DE', currencyCode: 'EUR' },
    },
];
```

## References

- [platforms/android.md](../platforms/android.md)
- [platforms/expo.md](../platforms/expo.md)
