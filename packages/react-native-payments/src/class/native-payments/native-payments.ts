import { NativeModules, Platform } from 'react-native';

import { isDefined } from '@rnw-community/shared';

import type { NativePaymentsChangeEventsInterface } from '../../interface/native-payments-change-events.interface';
import type { NativePaymentsRetryInterface } from '../../interface/native-payments-retry.interface';
import type { Spec } from '../../NativePayments';
import type { Maybe } from '@rnw-community/shared';

const LINKING_ERROR = `The package 'react-native-payments' doesn't seem to be linked. Make sure: \n\n${Platform.select({
    ios: "- You have run 'pod install'\n",
    default: '',
})}- You rebuilt the app after installing the package\n- You are not using Expo Go\n`;

type NativePaymentsOptionalInterface = NativePaymentsChangeEventsInterface & NativePaymentsRetryInterface;

type NativePaymentsType = NativePaymentsOptionalInterface & Omit<Spec, keyof NativePaymentsOptionalInterface>;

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

const getTurboPaymentsModule = (): Maybe<NativePaymentsType> =>
    // oxlint-disable-next-line @typescript-eslint/no-require-imports, n/no-missing-require, @typescript-eslint/no-unsafe-member-access, typescript/no-unsafe-return -- require() is untyped, the codegen spec is the module shape
    require('../../NativePayments').default;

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
