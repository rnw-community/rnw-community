import type { PaymentMethodChangeEventListener } from '../type/payment-method-change-event-listener.type';
import type { PaymentRequestEventListener } from '../type/payment-request-event-listener.type';

export const toPaymentRequestEventListener = (
    listener: PaymentMethodChangeEventListener | PaymentRequestEventListener
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the dispatcher passes a PaymentMethodChangeEvent only to listeners registered for paymentmethodchange
): PaymentRequestEventListener => listener as PaymentRequestEventListener;
