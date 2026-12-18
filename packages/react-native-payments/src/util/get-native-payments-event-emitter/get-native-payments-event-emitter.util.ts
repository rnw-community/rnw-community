import { NativeEventEmitter } from 'react-native';

import { isDefined } from '@rnw-community/shared';

import { NativePayments } from '../../class/native-payments/native-payments';

import type { PaymentRequestEventPayloadInterface } from '../../interface/payment-request-event-payload.interface';
import type { PaymentRequestEventType } from '../../type/payment-request-event.type';
import type { Maybe } from '@rnw-community/shared';

type NativePaymentsEventEmitter = NativeEventEmitter<
    Readonly<Record<PaymentRequestEventType, readonly [PaymentRequestEventPayloadInterface]>>
>;

const hasEventMethods = (
    nativeModule: typeof NativePayments
): nativeModule is typeof NativePayments & Required<Pick<typeof NativePayments, 'addListener' | 'removeListeners'>> =>
    isDefined(nativeModule.addListener) && isDefined(nativeModule.removeListeners);

let nativePaymentsEventEmitter: Maybe<NativePaymentsEventEmitter> = null;

export const getNativePaymentsEventEmitter = (): Maybe<NativePaymentsEventEmitter> => {
    if (!hasEventMethods(NativePayments)) {
        return null;
    }

    nativePaymentsEventEmitter ??= new NativeEventEmitter(NativePayments);

    return nativePaymentsEventEmitter;
};
