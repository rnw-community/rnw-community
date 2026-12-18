import type { PaymentMethodNameEnum } from '../../enum/payment-method-name.enum';
import type { PaymentItem } from './payment-item';

/**
 * The W3C `PaymentDetailsModifier` dictionary.
 *
 * @see https://www.w3.org/TR/payment-request/#paymentdetailsmodifier-dictionary
 */
export interface PaymentDetailsModifier {
    additionalDisplayItems?: PaymentItem[];
    data?: Record<string, unknown>;
    supportedMethods: PaymentMethodNameEnum;
    total?: PaymentItem;
}
