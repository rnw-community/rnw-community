import { NativeModules, Platform } from 'react-native';

import { isDefined } from '@rnw-community/shared';

import { getTurboPaymentsModule } from '../../util/get-turbo-payments-module/get-turbo-payments-module.util';

import type { NativePaymentsType } from '../../type/native-payments.type';
import type { Maybe } from '@rnw-community/shared';

const LINKING_ERROR = `The package 'react-native-payments' doesn't seem to be linked. Make sure: \n\n${Platform.select({
    ios: "- You have run 'pod install'\n",
    default: '',
})}- You rebuilt the app after installing the package\n- You are not using Expo Go\n`;

const optionalNativeMethodNames = new Set<PropertyKey>([
    'addListener',
    'removeListeners',
    'retry',
    'setActiveEvents',
    'updatePaymentDetails',
]);

// @ts-expect-error global.__turboModuleProxy is untyped
// oxlint-disable-next-line no-underscore-dangle
const isTurboModuleEnabled = isDefined(global.__turboModuleProxy);

const nativeModules: Readonly<{ Payments?: Maybe<NativePaymentsType> }> = NativeModules;

const PaymentsModule = isTurboModuleEnabled ? getTurboPaymentsModule() : nativeModules.Payments;

const PaymentsProxy = new Proxy<NativePaymentsType>(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the handler throws on every non-optional member, so the empty target never needs the module shape
    {} as NativePaymentsType,
    {
        get(_target: NativePaymentsType, propertyName: PropertyKey) {
            if (optionalNativeMethodNames.has(propertyName)) {
                return void 0;
            }

            throw new Error(LINKING_ERROR);
        },
    }
);

export const NativePayments: NativePaymentsType = isDefined(PaymentsModule) ? PaymentsModule : PaymentsProxy;
