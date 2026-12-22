import { isArray, isDefined, isString } from '@rnw-community/shared';

import type { PaymentMethodData } from '../@standard/w3c/payment-method-data';
import type { ClassType } from '@rnw-community/shared';

const countryCodePattern = /^[A-Z]{2}$/u;

const isCountryCode = (country: unknown): boolean => isString(country) && countryCodePattern.test(country);

export const validateSupportedCountries = (methodData: PaymentMethodData[], ErrorType: ClassType<Error>): void => {
    methodData.forEach(paymentMethodData => {
        const { supportedCountries } = paymentMethodData.data as { supportedCountries?: unknown };

        if (!isDefined(supportedCountries)) {
            return;
        }

        if (!isArray(supportedCountries)) {
            throw new ErrorType('supportedCountries must be an array of country codes');
        }

        const invalidIndex = supportedCountries.findIndex(country => !isCountryCode(country));

        if (invalidIndex !== -1) {
            throw new ErrorType(
                `'${String(supportedCountries[invalidIndex])}' is not an uppercase ISO 3166-1 alpha-2 country code`
            );
        }
    });
};
