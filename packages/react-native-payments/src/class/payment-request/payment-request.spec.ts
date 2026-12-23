import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';

import { Platform } from 'react-native';

import { emptyFn, wait } from '@rnw-community/shared';

import { AndroidPaymentMethodTokenizationType } from '../../@standard/android/enum/android-payment-method-tokenization-type.enum';
import { IOSPKContactField } from '../../@standard/ios/enum/ios-pk-contact-field.enum';
import { IosPKMerchantCapability } from '../../@standard/ios/enum/ios-pk-merchant-capability.enum';
import { IosPKPaymentMethodType } from '../../@standard/ios/enum/ios-pk-payment-method-type.enum';
import { changeEventTimeoutMs } from '../../constant/change-event-timeout-ms';
import { EnvironmentEnum } from '../../enum/environment.enum';
import { PaymentAddressFieldEnum } from '../../enum/payment-address-field.enum';
import { PaymentContactFieldEnum } from '../../enum/payment-contact-field.enum';
import { PaymentMethodNameEnum } from '../../enum/payment-method-name.enum';
import { PaymentShippingTypeEnum } from '../../enum/payment-shipping-type.enum';
import { PaymentUpdateErrorTypeEnum } from '../../enum/payment-update-error-type.enum';
import { PaymentsErrorEnum } from '../../enum/payments-error.enum';
import { SupportedNetworkEnum } from '../../enum/supported-networks.enum';
import { ConstructorError } from '../../error/constructor.error';
import { DOMException } from '../../error/dom.exception';
import { PaymentsError } from '../../error/payments.error';
import { getNativePaymentsEventEmitter } from '../../util/get-native-payments-event-emitter/get-native-payments-event-emitter.util';
import { registerAndroidChangeEventsTask } from '../../util/register-android-change-events-task/register-android-change-events-task.util';
import { NativePayments } from '../native-payments/native-payments';
import { PaymentMethodChangeEvent } from '../payment-method-change-event/payment-method-change-event';
import { IosPaymentResponse } from '../payment-response/ios-payment-response';

import { PaymentRequest } from './payment-request';

import type { AndroidPaymentMethodDataInterface } from '../../@standard/android/mapping/android-payment-method-data.interface';
import type { AndroidAutomaticReloadTransactionInfo } from '../../@standard/android/request/android-automatic-reload-transaction-info.interface';
import type { AndroidDeferredTransactionInfo } from '../../@standard/android/request/android-deferred-transaction-info.type';
import type { AndroidPaymentDataRequest } from '../../@standard/android/request/android-payment-data-request';
import type { AndroidRecurringTransactionInfo } from '../../@standard/android/request/android-recurring-transaction-info.interface';
import type { AndroidTransactionInfo } from '../../@standard/android/request/android-transaction-info';
import type { IosPaymentMethodDataInterface } from '../../@standard/ios/mapping/ios-payment-method-data.interface';
import type { IosPaymentDataRequest } from '../../@standard/ios/request/ios-payment-data-request';
import type { PaymentDetailsInit } from '../../@standard/w3c/payment-details-init';
import type { PaymentDetailsModifier } from '../../@standard/w3c/payment-details-modifier';
import type { PaymentDetailsUpdate } from '../../@standard/w3c/payment-details-update';
import type { PaymentItem } from '../../@standard/w3c/payment-item';
import type { PaymentMethodData } from '../../@standard/w3c/payment-method-data';
import type { PaymentShippingOption } from '../../@standard/w3c/payment-shipping-option';
import type { NativePaymentDetailsUpdateInterface } from '../../interface/native-payment-details-update.interface';
import type { PaymentRequestEventPayloadInterface } from '../../interface/payment-request-event-payload.interface';
import type { PaymentResponseAddressInterface } from '../../interface/payment-response-address.interface';
import type { PaymentRequestEventType } from '../../type/payment-request-event.type';
import type { PaymentRequestUpdateEvent } from '../payment-request-update-event/payment-request-update-event';
import type { Maybe } from '@rnw-community/shared';
import type { NativeEventEmitter } from 'react-native';

const { setActiveEventsMock, updatePaymentDetailsMock } = vi.hoisted(() => ({
    setActiveEventsMock: vi.fn<(requestId: string, eventNames: string[]) => Promise<void>>(),
    updatePaymentDetailsMock:
        vi.fn<
            (
                update: NativePaymentDetailsUpdateInterface,
                displayItems: PaymentItem[],
                shippingOptions: PaymentShippingOption[]
            ) => Promise<void>
        >(),
}));

vi.mock('../native-payments/native-payments', () => ({
    NativePayments: {
        canMakePayments: vi.fn(),
        hasEnrolledInstrument: vi.fn(),
        show: vi.fn(),
        abort: vi.fn(),
        setActiveEvents: setActiveEventsMock,
        updatePaymentDetails: updatePaymentDetailsMock,
    },
}));

vi.mock('../../util/get-native-payments-event-emitter/get-native-payments-event-emitter.util', () => ({
    getNativePaymentsEventEmitter: vi.fn(),
}));

vi.mock('../../util/register-android-change-events-task/register-android-change-events-task.util', () => ({
    registerAndroidChangeEventsTask: vi.fn(),
}));

vi.mock('react-native', () => ({
    Platform: {
        OS: 'android',
    },
}));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters -- the validators are exercised with values the types forbid
const castTo = <T>(value: unknown): T => value as T;

describe('PaymentRequest', () => {
    const paymentDetails = {
        total: {
            label: 'Total',
            amount: { currency: 'USD', value: '10.00' },
        },
    };

    beforeEach(() => {
        vi.clearAllMocks();

        setActiveEventsMock.mockResolvedValue(undefined);
        updatePaymentDetailsMock.mockResolvedValue(undefined);
    });

    describe('validation', () => {
        const methodData: AndroidPaymentMethodDataInterface = {
            supportedMethods: PaymentMethodNameEnum.AndroidPay,
            data: {
                currencyCode: 'USD',
                countryCode: 'US',
                supportedNetworks: [SupportedNetworkEnum.Visa, SupportedNetworkEnum.Mastercard],
                environment: EnvironmentEnum.TEST,
                gatewayConfig: {
                    gateway: 'exampleGateway',
                    gatewayMerchantId: 'exampleMerchantId',
                },
            },
        };

        it('should throw ConstructorError for every constructor validation failure', () => {
            expect.hasAssertions();

            expect(() => new PaymentRequest([], castTo<PaymentDetailsInit>({}))).toThrow(ConstructorError);
            expect(() => new PaymentRequest(castTo<PaymentMethodData[]>(undefined), paymentDetails)).toThrow(
                ConstructorError
            );
            expect(
                () => new PaymentRequest([castTo<PaymentMethodData>({ supportedMethods: undefined })], paymentDetails)
            ).toThrow(ConstructorError);
            expect(() => new PaymentRequest([methodData], castTo<PaymentDetailsInit>({ total: undefined }))).toThrow(
                ConstructorError
            );
            expect(
                () =>
                    new PaymentRequest([methodData], {
                        total: { label: 'Total', amount: { currency: 'USD', value: '-1.00' } },
                    })
            ).toThrow(ConstructorError);
        });

        it('should reject Google Pay method data whose supportedNetworks Google Pay cannot accept', () => {
            expect.hasAssertions();

            expect(
                () =>
                    new PaymentRequest(
                        [
                            {
                                ...methodData,
                                data: { ...methodData.data, supportedNetworks: [SupportedNetworkEnum.Bancontact] },
                            },
                        ],
                        paymentDetails
                    )
            ).toThrow(new ConstructorError(`supportedNetworks contains no card network that Google Pay accepts`));
        });

        it('should throw when payment methods not passed', () => {
            expect.assertions(2);

            expect(() => new PaymentRequest([], castTo<PaymentDetailsInit>({}))).toThrow(
                new ConstructorError(`At least one payment method is required`)
            );

            expect(() => new PaymentRequest(castTo<PaymentMethodData[]>(undefined), paymentDetails)).toThrow(
                new ConstructorError(`At least one payment method is required`)
            );
        });

        it('should throw when payment methods supportedMethods not passed', () => {
            expect.assertions(2);

            expect(
                () => new PaymentRequest([castTo<PaymentMethodData>({ supportedMethods: undefined })], paymentDetails)
            ).toThrow(new ConstructorError(`required member supportedMethods is undefined.`));

            expect(() => new PaymentRequest([castTo<PaymentMethodData>({})], paymentDetails)).toThrow(
                new ConstructorError(`required member supportedMethods is undefined.`)
            );
        });

        describe(`payment details total`, () => {
            it('should throw when total is not defined', () => {
                expect.assertions(1);

                const invalidPaymentDetails = castTo<PaymentDetailsInit>({});

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`required member total is undefined.`)
                );
            });

            it('should throw when total.amount is not defined', () => {
                expect.assertions(1);

                const invalidPaymentDetails = castTo<PaymentDetailsInit>({
                    total: {
                        label: 'Total',
                    },
                });

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`Missing required member(s): amount, label.`)
                );
            });

            it('should throw when total.amount.value is not defined', () => {
                expect.assertions(1);

                const invalidPaymentDetails = castTo<PaymentDetailsInit>({
                    total: {
                        label: 'Total',
                        amount: {},
                    },
                });

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`Missing required member(s): amount, label.`)
                );
            });

            it('should throw when total.amount.value is not monetary', () => {
                expect.assertions(1);

                const invalidPaymentDetails = castTo<PaymentDetailsInit>({
                    total: {
                        label: 'Total',
                        amount: {
                            currency: 'USD',
                            value: true,
                        },
                    },
                });

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`'true' is not a valid amount format for total`)
                );
            });

            it('should throw when total.amount.value is negative', () => {
                expect.assertions(1);

                const invalidPaymentDetails = {
                    total: {
                        label: 'Total',
                        amount: {
                            currency: 'USD',
                            value: '-10.00',
                        },
                    },
                };

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`Total amount value should be non-negative`)
                );
            });

            it('should NOT throw when total.amount.value is zero', () => {
                expect.assertions(2);

                const zeroTotal = { label: 'Total', amount: { currency: 'USD', value: '0.00' } };

                expect(() => new PaymentRequest([methodData], { total: zeroTotal })).not.toThrow();
                expect(
                    () =>
                        new PaymentRequest([methodData], {
                            total: { ...zeroTotal, amount: { currency: 'USD', value: '0' } },
                        })
                ).not.toThrow();
            });

            it('should throw when total.amount.value ends with dot', () => {
                expect.assertions(1);

                const invalidPaymentDetails = {
                    total: {
                        label: 'Total',
                        amount: {
                            currency: 'USD',
                            value: '10.00.',
                        },
                    },
                };

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`'10.00.' is not a valid amount format for total`)
                );
            });

            it('should throw when total.amount.value is a negative number', () => {
                expect.hasAssertions();

                const invalidPaymentDetails = castTo<PaymentDetailsInit>({
                    total: {
                        label: 'Total',
                        amount: {
                            currency: 'USD',
                            value: -10,
                        },
                    },
                });

                expect(() => new PaymentRequest([methodData], invalidPaymentDetails)).toThrow(
                    new ConstructorError(`Total amount value should be non-negative`)
                );
            });

            it('should NOT throw when total.amount.value is a non-negative number', () => {
                expect.hasAssertions();

                const validPaymentDetails = castTo<PaymentDetailsInit>({
                    total: {
                        label: 'Total',
                        amount: {
                            currency: 'USD',
                            value: 10,
                        },
                    },
                });

                expect(() => new PaymentRequest([methodData], validPaymentDetails)).not.toThrow();
            });
        });

        describe(`payment details displayItems`, () => {
            const paymentDetailsWithTotal: PaymentDetailsInit = {
                total: {
                    label: 'Total',
                    amount: {
                        currency: 'USD',
                        value: '10.00',
                    },
                },
            };

            it('should NOT throw when displayItems is not defined or empty', () => {
                expect.assertions(2);

                expect(() => new PaymentRequest([methodData], paymentDetailsWithTotal)).not.toThrow();
                expect(
                    () => new PaymentRequest([methodData], { ...paymentDetailsWithTotal, displayItems: [] })
                ).not.toThrow();
            });

            it('should throw when displayItems item has in proper shape', () => {
                expect.assertions(3);

                expect(
                    () =>
                        new PaymentRequest([methodData], {
                            ...paymentDetailsWithTotal,
                            displayItems: [castTo<PaymentItem>(undefined)],
                        })
                ).toThrow(new ConstructorError(`required member value is undefined.`));

                expect(
                    () =>
                        new PaymentRequest([methodData], {
                            ...paymentDetailsWithTotal,
                            displayItems: [castTo<PaymentItem>({})],
                        })
                ).toThrow(new ConstructorError(`required member value is undefined.`));

                expect(
                    () =>
                        new PaymentRequest([methodData], {
                            ...paymentDetailsWithTotal,
                            displayItems: [castTo<PaymentItem>({ amount: {} })],
                        })
                ).toThrow(new ConstructorError(`required member value is undefined.`));
            });

            it('should throw when displayItems item.amount.value is not monetary', () => {
                expect.assertions(1);

                expect(
                    () =>
                        new PaymentRequest([methodData], {
                            ...paymentDetailsWithTotal,
                            displayItems: [castTo<PaymentItem>({ amount: { currency: 'USD', value: true } })],
                        })
                ).toThrow(new ConstructorError(`'true' is not a valid amount format for display items`));
            });
        });

        describe(`payment details shippingOptions`, () => {
            const paymentDetailsWithTotal: PaymentDetailsInit = {
                total: { label: 'Total', amount: { currency: 'USD', value: '10.00' } },
            };

            const constructWithShippingOptions = (shippingOptions: unknown[]): PaymentRequest =>
                new PaymentRequest([methodData], {
                    ...paymentDetailsWithTotal,
                    shippingOptions: castTo<PaymentShippingOption[]>(shippingOptions),
                });

            it('should NOT throw when shippingOptions is not defined or empty', () => {
                expect.hasAssertions();

                expect(() => new PaymentRequest([methodData], paymentDetailsWithTotal)).not.toThrow();
                expect(() => constructWithShippingOptions([])).not.toThrow();
                expect(() =>
                    constructWithShippingOptions([
                        { id: 'express', label: 'Express', amount: { currency: 'USD', value: '5.00' } },
                    ])
                ).not.toThrow();
            });

            it('should throw when a shipping option has no id or no label', () => {
                expect.hasAssertions();

                const expectedError = new ConstructorError(`Missing required member(s): id, label.`);
                const amount = { currency: 'USD', value: '5.00' };

                expect(() => constructWithShippingOptions([undefined])).toThrow(expectedError);
                expect(() => constructWithShippingOptions([{ label: 'Express', amount }])).toThrow(expectedError);
                expect(() => constructWithShippingOptions([{ id: 'express', label: '', amount }])).toThrow(expectedError);
            });

            it('should throw when a shipping option has no amount value', () => {
                expect.hasAssertions();

                const expectedError = new ConstructorError(`required member value is undefined.`);

                expect(() => constructWithShippingOptions([{ id: 'express', label: 'Express' }])).toThrow(expectedError);
                expect(() => constructWithShippingOptions([{ id: 'express', label: 'Express', amount: {} }])).toThrow(
                    expectedError
                );
            });

            it('should throw when a shipping option amount value is not monetary', () => {
                expect.hasAssertions();

                expect(() =>
                    constructWithShippingOptions([
                        { id: 'express', label: 'Express', amount: { currency: 'USD', value: '5.00.' } },
                    ])
                ).toThrow(new ConstructorError(`'5.00.' is not a valid amount format for shipping options`));
            });
        });

        describe(`payment details modifiers`, () => {
            const paymentDetailsWithTotal: PaymentDetailsInit = {
                total: { label: 'Total', amount: { currency: 'USD', value: '10.00' } },
            };

            const constructWithModifiers = (modifiers: unknown[]): PaymentRequest =>
                new PaymentRequest([methodData], {
                    ...paymentDetailsWithTotal,
                    modifiers: castTo<PaymentDetailsModifier[]>(modifiers),
                });

            it('should NOT throw when modifiers is not defined or empty', () => {
                expect.hasAssertions();

                expect(() => new PaymentRequest([methodData], paymentDetailsWithTotal)).not.toThrow();
                expect(() => constructWithModifiers([])).not.toThrow();
                expect(() => constructWithModifiers([{ supportedMethods: PaymentMethodNameEnum.AndroidPay }])).not.toThrow();
            });

            it('should throw when a modifier has no supportedMethods', () => {
                expect.hasAssertions();

                const expectedError = new ConstructorError(`required member supportedMethods is undefined.`);

                expect(() => constructWithModifiers([undefined])).toThrow(expectedError);
                expect(() => constructWithModifiers([{}])).toThrow(expectedError);
            });

            it('should throw when a modifier total is negative', () => {
                expect.hasAssertions();

                expect(() =>
                    constructWithModifiers([
                        {
                            supportedMethods: PaymentMethodNameEnum.AndroidPay,
                            total: { label: 'Discounted', amount: { currency: 'USD', value: '-1.00' } },
                        },
                    ])
                ).toThrow(new ConstructorError(`Total amount value should be non-negative`));
            });

            it('should throw when a modifier additionalDisplayItems entry is invalid', () => {
                expect.hasAssertions();

                expect(() =>
                    constructWithModifiers([
                        {
                            supportedMethods: PaymentMethodNameEnum.AndroidPay,
                            additionalDisplayItems: [{ amount: { currency: 'USD', value: true } }],
                        },
                    ])
                ).toThrow(new ConstructorError(`'true' is not a valid amount format for display items`));
            });
        });

        describe(`methodData.data.supportedCountries`, () => {
            it('should NOT throw for uppercase ISO 3166-1 alpha-2 codes', () => {
                expect.hasAssertions();

                expect(
                    () =>
                        new PaymentRequest(
                            [{ ...methodData, data: { ...methodData.data, supportedCountries: ['US', 'GB'] } }],
                            paymentDetails
                        )
                ).not.toThrow();
            });

            it('should throw when supportedCountries is not an array', () => {
                expect.hasAssertions();

                const invalidMethodData = castTo<AndroidPaymentMethodDataInterface>({
                    ...methodData,
                    data: { ...methodData.data, supportedCountries: 'US' },
                });

                expect(() => new PaymentRequest([invalidMethodData], paymentDetails)).toThrow(
                    new ConstructorError('supportedCountries must be an array of country codes')
                );
            });

            it.each([['us'], ['USA'], [''], [true], [null]])('should throw for the country code %p', country => {
                expect.hasAssertions();

                const invalidMethodData = castTo<AndroidPaymentMethodDataInterface>({
                    ...methodData,
                    data: { ...methodData.data, supportedCountries: ['US', country] },
                });

                expect(() => new PaymentRequest([invalidMethodData], paymentDetails)).toThrow(
                    new ConstructorError(`'${String(country)}' is not an uppercase ISO 3166-1 alpha-2 country code`)
                );
            });
        });

        describe(`methodData.data.shippingType`, () => {
            it('should NOT throw when shippingType is not defined', () => {
                expect.hasAssertions();

                expect(() => new PaymentRequest([methodData], paymentDetails)).not.toThrow();
            });

            it('should NOT throw for every valid shippingType', () => {
                expect.hasAssertions();

                Object.values(PaymentShippingTypeEnum).forEach(shippingType => {
                    expect(
                        () =>
                            new PaymentRequest(
                                [{ ...methodData, data: { ...methodData.data, shippingType } }],
                                paymentDetails
                            )
                    ).not.toThrow();
                });
            });

            it('should throw when shippingType is invalid', () => {
                expect.hasAssertions();

                const invalidMethodData = castTo<AndroidPaymentMethodDataInterface>({
                    ...methodData,
                    data: { ...methodData.data, shippingType: 'invalid' },
                });

                expect(() => new PaymentRequest([invalidMethodData], paymentDetails)).toThrow(
                    new ConstructorError(`'invalid' is not a valid shippingType`)
                );
            });
        });

        describe('spec-conformant error identity', () => {
            const expectConstructionTypeError = (construct: () => PaymentRequest): void => {
                expect(construct).toThrow(TypeError);
                expect(construct).toThrow(ConstructorError);

                try {
                    construct();
                    throw new Error('expected construction to throw');
                } catch (error) {
                    // oxlint-disable-next-line bun:test/no-conditional-expect -- the throw above guarantees the catch runs, and each test pins its assertion count
                    expect(error).toBeInstanceOf(TypeError);
                    // oxlint-disable-next-line bun:test/no-conditional-expect -- the throw above guarantees the catch runs, and each test pins its assertion count
                    expect(error instanceof Error && error.name).toBe('TypeError');
                }
            };

            it('rejects a missing payment method as a spec-mandated TypeError', () => {
                expect.hasAssertions();
                expect.assertions(4);

                expectConstructionTypeError(() => new PaymentRequest([], castTo<PaymentDetailsInit>({})));
            });

            it('rejects a negative total as a spec-mandated TypeError', () => {
                expect.assertions(4);

                const invalidPaymentDetails = {
                    total: { label: 'Total', amount: { currency: 'USD', value: '-10.00' } },
                };

                expectConstructionTypeError(() => new PaymentRequest([methodData], invalidPaymentDetails));
            });
        });
    });

    describe('PaymentRequest on Android', () => {
        const androidMethodData: AndroidPaymentMethodDataInterface = {
            supportedMethods: PaymentMethodNameEnum.AndroidPay,
            data: {
                currencyCode: 'USD',
                countryCode: 'US',
                supportedNetworks: [SupportedNetworkEnum.Visa, SupportedNetworkEnum.Mastercard],
                environment: EnvironmentEnum.TEST,
                gatewayConfig: {
                    gateway: 'exampleGateway',
                    gatewayMerchantId: 'exampleMerchantId',
                },
            },
        };

        beforeEach(() => {
            Platform.OS = 'android';
        });

        it('should initialize with the correct id', () => {
            expect.assertions(2);

            const request = new PaymentRequest([androidMethodData], paymentDetails);

            expect(request.id).toBeDefined();
            expect(request.state).toBe('created');
        });

        it('should throw when `canMakePayment` is called in invalid state', async () => {
            expect.assertions(1);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'closed';

            await expect(request.canMakePayment()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it('should throw when NativePayments.show rejects', async () => {
            expect.assertions(2);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'created';
            vi.mocked(NativePayments.show).mockRejectedValue(new DOMException(PaymentsErrorEnum.NotAllowedError));

            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.NotAllowedError));
            expect(NativePayments.show).toHaveBeenCalledWith(request.id, expect.any(String), expect.any(Object));
        });

        it('should return true from `canMakePayment` when valid', async () => {
            expect.assertions(2);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            vi.mocked(NativePayments.canMakePayments).mockResolvedValue(true);

            const result = await request.canMakePayment();

            expect(NativePayments.canMakePayments).toHaveBeenCalledWith(expect.any(String), {
                environment: EnvironmentEnum.TEST,
            });
            expect(result).toBe(true);
        });

        it.each(['canMakePayments', 'hasEnrolledInstrument'] as const)(
            'should pass the method data environment to `NativePayments.%s`',
            async nativeMethodName => {
                expect.hasAssertions();

                const productionMethodData = {
                    ...androidMethodData,
                    data: { ...androidMethodData.data, environment: EnvironmentEnum.PRODUCTION },
                };
                const request = new PaymentRequest([productionMethodData], paymentDetails);
                vi.mocked(NativePayments[nativeMethodName]).mockResolvedValue(true);

                await (nativeMethodName === 'canMakePayments' ? request.canMakePayment() : request.hasEnrolledInstrument());

                expect(NativePayments[nativeMethodName]).toHaveBeenCalledWith(expect.any(String), {
                    environment: EnvironmentEnum.PRODUCTION,
                });
            }
        );

        it('should throw when `hasEnrolledInstrument` is called in invalid state', async () => {
            expect.hasAssertions();

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'closed';

            await expect(request.hasEnrolledInstrument()).rejects.toThrow(
                new DOMException(PaymentsErrorEnum.InvalidStateError)
            );
        });

        it('should return true from `hasEnrolledInstrument` when valid', async () => {
            expect.hasAssertions();

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            vi.mocked(NativePayments.hasEnrolledInstrument).mockResolvedValue(true);

            const result = await request.hasEnrolledInstrument();

            expect(NativePayments.hasEnrolledInstrument).toHaveBeenCalledWith(expect.any(String), {
                environment: EnvironmentEnum.TEST,
            });
            expect(result).toBe(true);
        });

        it('should throw when `show` is called in invalid state', async () => {
            expect.assertions(1);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'closed';

            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it(`should handle 'examplePaymentMethodToken' tokenization type`, async () => {
            expect.assertions(3);

            vi.mocked(NativePayments.show).mockResolvedValue(
                JSON.stringify({
                    apiVersion: 2,
                    apiVersionMinor: 0,
                    email: 'test@example.com',
                    paymentMethodData: {
                        info: {},
                        tokenizationData: {
                            type: 'PAYMENT_GATEWAY',
                            token: 'examplePaymentMethodToken',
                        },
                    },
                })
            );

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'created';
            const result = await request.show();

            expect(NativePayments.show).toHaveBeenCalledWith(request.id, expect.any(String), expect.any(Object));
            expect(result.details.androidPayToken.rawToken).toBe('examplePaymentMethodToken');
            expect(request.state).toBe<unknown>('closed');
        });

        it('should throw when `NativePayments.show` returns invalid data', async () => {
            expect.assertions(1);

            vi.mocked(NativePayments.show).mockResolvedValue(`...`);
            const expectedError = new PaymentsError(`Failed parsing PaymentRequest details`);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'created';

            await expect(request.show()).rejects.toThrow(expectedError);
        });

        it('should call NativePayments.show and resolve correctly', async () => {
            expect.assertions(3);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'created';
            vi.mocked(NativePayments.show).mockResolvedValue(
                JSON.stringify({
                    apiVersion: 2,
                    apiVersionMinor: 0,
                    email: 'test@example.com',
                    paymentMethodData: {
                        info: {
                            billingAddress: {
                                countryCode: 'US',
                                name: 'John Doe',
                                phoneNumber: '+1234567890',
                                postalCode: '12345',
                                address1: '123 Main St',
                                address2: 'Suite 1',
                                address3: 'Building B',
                                administrativeArea: 'CA',
                                locality: 'Mountain View',
                                sortingCode: '123',
                            },
                            cardDetails: '1234',
                            cardNetwork: 'VISA',
                            assuranceDetails: {
                                accountVerified: true,
                                cardHolderAuthenticated: true,
                            },
                        },
                        tokenizationData: {
                            type: 'PAYMENT_GATEWAY',
                            token: JSON.stringify({
                                protocolVersion: 'ECv2',
                                signature: 'testSignature',
                                signedMessage: JSON.stringify({
                                    encryptedMessage: 'testEncryptedMessage',
                                    ephemeralPublicKey: 'testEphemeralPublicKey',
                                    tag: 'testTag',
                                }),
                                intermediateSigningKey: {
                                    signatures: ['testSignature'],
                                    signedKey: JSON.stringify({
                                        keyExpiration: '2024-01-01T00:00:00.000Z',
                                        keyValue: 'testKeyValue',
                                    }),
                                },
                            }),
                        },
                    },
                    shippingAddress: {
                        countryCode: 'US',
                        name: 'Jane Doe',
                        phoneNumber: '+9876543210',
                        postalCode: '54321',
                        address1: '456 Elm St',
                        address2: 'Apt 2',
                        address3: '',
                        administrativeArea: 'NY',
                        locality: 'New York',
                        sortingCode: '',
                    },
                })
            );

            const result = await request.show();

            expect(NativePayments.show).toHaveBeenCalledWith(request.id, expect.any(String), expect.any(Object));
            expect(result).toBeDefined();
            expect(request.state).toBe<unknown>('closed');
        });

        it('should throw when `abort` is called in invalid state', async () => {
            expect.assertions(1);

            const request = new PaymentRequest([androidMethodData], paymentDetails);

            await expect(request.abort()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it('should throw when `NativePayments.abort` rejects', async () => {
            expect.assertions(1);

            const expectedError = new PaymentsError(`Failed aborting PaymentRequest`);
            vi.mocked(NativePayments.abort).mockRejectedValue(expectedError);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'interactive';

            await expect(request.abort()).rejects.toThrow(expectedError);
        });

        it('should call NativePayments.abort and reject correctly when aborted', async () => {
            expect.assertions(2);

            const request = new PaymentRequest([androidMethodData], paymentDetails);
            request.state = 'interactive';
            vi.mocked(NativePayments.abort).mockResolvedValue(undefined);

            await request.abort();

            expect(NativePayments.abort).toHaveBeenCalledWith();
            expect(request.state).toBe<unknown>('closed');
        });

        it('should throw NotSupportedError if platform payment method is not found', () => {
            expect.assertions(1);

            const invalidMethodData = castTo<PaymentMethodData[]>([
                {
                    supportedMethods: 'unsupported-method',
                    data: {},
                },
            ]);

            expect(() => new PaymentRequest(invalidMethodData, paymentDetails)).toThrow(
                new DOMException(PaymentsErrorEnum.NotSupportedError)
            );
        });

        describe('transactionInfo serialization', () => {
            const getSerializedTransactionInfo = async (
                requestMethodData: AndroidPaymentMethodDataInterface,
                details: PaymentDetailsInit = paymentDetails
            ): Promise<AndroidTransactionInfo> => {
                vi.mocked(NativePayments.canMakePayments).mockResolvedValue(true);

                await new PaymentRequest([requestMethodData], details).canMakePayment();

                const [[serializedMethodData]] = vi.mocked(NativePayments.canMakePayments).mock.calls;

                return castTo<AndroidTransactionInfo>(
                    castTo<AndroidPaymentDataRequest>(JSON.parse(serializedMethodData)).transactionInfo
                );
            };

            it('should serialize FINAL totalPriceStatus and no optional fields by default', async () => {
                expect.assertions(3);

                const transactionInfo = await getSerializedTransactionInfo(androidMethodData);

                expect(transactionInfo.totalPriceStatus).toBe('FINAL');
                expect(transactionInfo).not.toHaveProperty('checkoutOption');
                expect(transactionInfo).not.toHaveProperty('transactionId');
            });

            it('should serialize provided totalPriceStatus and transactionId with zero total', async () => {
                expect.assertions(3);

                const transactionInfo = await getSerializedTransactionInfo(
                    {
                        ...androidMethodData,
                        data: { ...androidMethodData.data, totalPriceStatus: 'NOT_CURRENTLY_KNOWN', transactionId: 'txn-1' },
                    },
                    { total: { label: 'Total', amount: { currency: 'USD', value: '0.00' } } }
                );

                expect(transactionInfo.totalPriceStatus).toBe('NOT_CURRENTLY_KNOWN');
                expect(transactionInfo.transactionId).toBe('txn-1');
                expect(transactionInfo.totalPrice).toBe('0.00');
            });

            it('should replace the total with a matching modifier before serializing transactionInfo', async () => {
                expect.assertions(2);

                const transactionInfo = await getSerializedTransactionInfo(androidMethodData, {
                    total: { label: 'Total', amount: { currency: 'USD', value: '10.00' } },
                    modifiers: [
                        {
                            supportedMethods: PaymentMethodNameEnum.AndroidPay,
                            total: { label: 'Discounted total', amount: { currency: 'USD', value: '8.00' } },
                        },
                    ],
                });

                expect(transactionInfo.totalPrice).toBe('8.00');
                expect(transactionInfo.totalPriceLabel).toBe('Discounted total');
            });

            it('should ignore a modifier for a non-matching platform payment method', async () => {
                expect.assertions(1);

                const transactionInfo = await getSerializedTransactionInfo(androidMethodData, {
                    total: { label: 'Total', amount: { currency: 'USD', value: '10.00' } },
                    modifiers: [
                        {
                            supportedMethods: PaymentMethodNameEnum.ApplePay,
                            total: { label: 'Discounted total', amount: { currency: 'USD', value: '8.00' } },
                        },
                    ],
                });

                expect(transactionInfo.totalPrice).toBe('10.00');
            });

            it('should serialize checkoutOption with default FINAL totalPriceStatus', async () => {
                expect.assertions(2);

                const transactionInfo = await getSerializedTransactionInfo({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, checkoutOption: 'COMPLETE_IMMEDIATE_PURCHASE' },
                });

                expect(transactionInfo.checkoutOption).toBe('COMPLETE_IMMEDIATE_PURCHASE');
                expect(transactionInfo.totalPriceStatus).toBe('FINAL');
            });

            it('should throw when checkoutOption COMPLETE_IMMEDIATE_PURCHASE is combined with non-FINAL totalPriceStatus', () => {
                expect.assertions(1);

                const invalidMethodData: AndroidPaymentMethodDataInterface = {
                    ...androidMethodData,
                    data: {
                        ...androidMethodData.data,
                        checkoutOption: 'COMPLETE_IMMEDIATE_PURCHASE',
                        totalPriceStatus: 'ESTIMATED',
                    },
                };

                expect(() => new PaymentRequest([invalidMethodData], paymentDetails)).toThrow(
                    new ConstructorError(`checkoutOption 'COMPLETE_IMMEDIATE_PURCHASE' requires totalPriceStatus 'FINAL'`)
                );
            });
        });

        describe('merchant-initiated transaction serialization', () => {
            const deferredTransactionInfo: AndroidDeferredTransactionInfo = {
                billingDateTime: '2026-12-01T08:00:00Z',
                label: 'Hotel Room Reservation',
                price: '200.00',
                priceStatus: 'FINAL',
                tokenUpdateUrl: 'https://api.merchant.com/token/update',
            };
            const recurringTransactionInfo: AndroidRecurringTransactionInfo = {
                billingAgreement: 'Cancel any time from your account',
                introductoryPeriodInfo: {
                    introductoryPeriodEndDateTime: '2026-12-08T00:00:00Z',
                    label: '7 Day Free Trial',
                    totalPrice: '0.00',
                },
                recurrenceItems: [
                    {
                        billingInitialDateTime: '2026-12-08T00:00:00Z',
                        label: 'Premium Plan Monthly Subscription',
                        price: '25.00',
                        priceStatus: 'FINAL',
                        recurrencePeriod: 'MONTH',
                        recurrencePeriodCount: 1,
                    },
                ],
            };
            const automaticReloadTransactionInfo: AndroidAutomaticReloadTransactionInfo = {
                immediateDisplayItems: [{ label: 'Initial reload', price: '30.00', type: 'LINE_ITEM' }],
                label: 'Gift Card Reload',
                minimumBalanceAmount: '20.00',
                reloadAmount: '30.00',
            };
            const zeroTotalDetails: PaymentDetailsInit = {
                total: { label: 'Due today', amount: { currency: 'USD', value: '0.00' } },
            };

            const getSerializedRequest = async (
                data: AndroidPaymentMethodDataInterface['data'],
                details: PaymentDetailsInit = zeroTotalDetails
            ): Promise<AndroidPaymentDataRequest> => {
                vi.mocked(NativePayments.canMakePayments).mockResolvedValue(true);

                await new PaymentRequest([{ ...androidMethodData, data }], details).canMakePayment();

                const [[serializedMethodData]] = vi.mocked(NativePayments.canMakePayments).mock.calls;

                return castTo<AndroidPaymentDataRequest>(JSON.parse(serializedMethodData));
            };

            it('should serialize deferredTransactionInfo in place of transactionInfo with a zero immediate total', async () => {
                expect.assertions(2);

                const request = await getSerializedRequest({
                    ...androidMethodData.data,
                    countryCode: 'US',
                    deferredTransactionInfo,
                    transactionId: 'txn-1',
                });

                expect(request).not.toHaveProperty('transactionInfo');
                expect(request.deferredTransactionInfo).toStrictEqual({
                    ...deferredTransactionInfo,
                    countryCode: 'US',
                    currencyCode: 'USD',
                    immediateTotalPrice: '0.00',
                    transactionId: 'txn-1',
                });
            });

            it('should serialize deferredTransactionInfo without a price when the price is not currently known', async () => {
                expect.assertions(1);

                const request = await getSerializedRequest({
                    ...androidMethodData.data,
                    countryCode: 'US',
                    deferredTransactionInfo: {
                        billingDateTime: '2026-12-01T08:00:00Z',
                        label: 'Pre-order',
                        priceStatus: 'NOT_CURRENTLY_KNOWN',
                    },
                });

                expect(request.deferredTransactionInfo).toStrictEqual({
                    billingDateTime: '2026-12-01T08:00:00Z',
                    countryCode: 'US',
                    currencyCode: 'USD',
                    immediateTotalPrice: '0.00',
                    label: 'Pre-order',
                    priceStatus: 'NOT_CURRENTLY_KNOWN',
                });
            });

            it('should serialize recurringTransactionInfo with the modifier-resolved total as immediateTotalPrice', async () => {
                expect.assertions(2);

                const request = await getSerializedRequest(
                    { ...androidMethodData.data, countryCode: 'US', recurringTransactionInfo },
                    {
                        total: { label: 'Total', amount: { currency: 'USD', value: '25.00' } },
                        modifiers: [
                            {
                                supportedMethods: PaymentMethodNameEnum.AndroidPay,
                                total: { label: 'Trial', amount: { currency: 'USD', value: '0.00' } },
                            },
                        ],
                    }
                );

                expect(request).not.toHaveProperty('transactionInfo');
                expect(request.recurringTransactionInfo).toStrictEqual({
                    ...recurringTransactionInfo,
                    countryCode: 'US',
                    currencyCode: 'USD',
                    immediateTotalPrice: '0.00',
                });
            });

            it('should serialize automaticReloadTransactionInfo in place of transactionInfo', async () => {
                expect.assertions(2);

                const request = await getSerializedRequest(
                    { ...androidMethodData.data, countryCode: 'US', automaticReloadTransactionInfo },
                    { total: { label: 'Initial reload', amount: { currency: 'USD', value: '30.00' } } }
                );

                expect(request).not.toHaveProperty('transactionInfo');
                expect(request.automaticReloadTransactionInfo).toStrictEqual({
                    ...automaticReloadTransactionInfo,
                    countryCode: 'US',
                    currencyCode: 'USD',
                    immediateTotalPrice: '30.00',
                });
            });

            it('should serialize transactionInfo and no merchant-initiated transaction info by default', async () => {
                expect.assertions(4);

                const request = await getSerializedRequest(androidMethodData.data, paymentDetails);

                expect(request.transactionInfo).toBeDefined();
                expect(request).not.toHaveProperty('deferredTransactionInfo');
                expect(request).not.toHaveProperty('recurringTransactionInfo');
                expect(request).not.toHaveProperty('automaticReloadTransactionInfo');
            });

            it('should serialize checkoutOption CONTINUE_TO_REVIEW into transactionInfo', async () => {
                expect.assertions(1);

                const request = await getSerializedRequest(
                    { ...androidMethodData.data, checkoutOption: 'CONTINUE_TO_REVIEW' },
                    paymentDetails
                );

                expect(request.transactionInfo?.checkoutOption).toBe('CONTINUE_TO_REVIEW');
            });

            it('should throw when more than one merchant-initiated transaction info is provided', () => {
                expect.assertions(1);

                const invalidData: AndroidPaymentMethodDataInterface['data'] = {
                    ...androidMethodData.data,
                    deferredTransactionInfo,
                    automaticReloadTransactionInfo,
                };

                expect(() => new PaymentRequest([{ ...androidMethodData, data: invalidData }], zeroTotalDetails)).toThrow(
                    new ConstructorError(
                        'Only one of deferredTransactionInfo, recurringTransactionInfo, automaticReloadTransactionInfo can be provided'
                    )
                );
            });

            it('should throw when a merchant-initiated transaction info is provided without countryCode', () => {
                expect.assertions(1);

                const { countryCode: _countryCode, ...dataWithoutCountryCode } = androidMethodData.data;
                const invalidData: AndroidPaymentMethodDataInterface['data'] = {
                    ...dataWithoutCountryCode,
                    recurringTransactionInfo,
                };

                expect(() => new PaymentRequest([{ ...androidMethodData, data: invalidData }], zeroTotalDetails)).toThrow(
                    new ConstructorError('recurringTransactionInfo requires countryCode')
                );
            });

            it('should throw when a merchant-initiated transaction info is combined with checkoutOption', () => {
                expect.assertions(1);

                const invalidData: AndroidPaymentMethodDataInterface['data'] = {
                    ...androidMethodData.data,
                    countryCode: 'US',
                    checkoutOption: 'DEFAULT',
                    automaticReloadTransactionInfo,
                };

                expect(() => new PaymentRequest([{ ...androidMethodData, data: invalidData }], zeroTotalDetails)).toThrow(
                    new ConstructorError(
                        'automaticReloadTransactionInfo cannot be combined with checkoutOption or totalPriceStatus'
                    )
                );
            });

            it('should throw when a merchant-initiated transaction info is combined with totalPriceStatus', () => {
                expect.assertions(1);

                const invalidData: AndroidPaymentMethodDataInterface['data'] = {
                    ...androidMethodData.data,
                    countryCode: 'US',
                    totalPriceStatus: 'ESTIMATED',
                    deferredTransactionInfo,
                };

                expect(() => new PaymentRequest([{ ...androidMethodData, data: invalidData }], zeroTotalDetails)).toThrow(
                    new ConstructorError(
                        'deferredTransactionInfo cannot be combined with checkoutOption or totalPriceStatus'
                    )
                );
            });

            it('should skip merchant-initiated transaction validation for non-Android method data', () => {
                expect.assertions(1);

                const iosMethodData: IosPaymentMethodDataInterface = {
                    supportedMethods: PaymentMethodNameEnum.ApplePay,
                    data: {
                        countryCode: 'US',
                        currencyCode: 'USD',
                        merchantIdentifier: 'merchant.com.example',
                        supportedNetworks: [SupportedNetworkEnum.Visa],
                    },
                };

                expect(() => new PaymentRequest([iosMethodData, androidMethodData], paymentDetails)).not.toThrow();
            });
        });

        describe('platform method data serialization', () => {
            const getSerializedAndroidMethodData = async (
                requestMethodData: AndroidPaymentMethodDataInterface
            ): Promise<AndroidPaymentDataRequest> => {
                vi.mocked(NativePayments.canMakePayments).mockClear().mockResolvedValue(true);

                await new PaymentRequest([requestMethodData], paymentDetails).canMakePayment();

                const [[serializedMethodData]] = vi.mocked(NativePayments.canMakePayments).mock.calls;

                return castTo<AndroidPaymentDataRequest>(JSON.parse(serializedMethodData));
            };

            it('should send only Google Pay card network names to native', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: {
                        ...androidMethodData.data,
                        supportedNetworks: [SupportedNetworkEnum.Mastercard, SupportedNetworkEnum.Bancontact],
                    },
                });

                expect(methodDataRequest.allowedPaymentMethods[0].parameters.allowedCardNetworks).toStrictEqual<unknown>([
                    'MASTERCARD',
                ]);
            });

            it('should require a full billing address when requestBillingAddress is set', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, requestBillingAddress: true, requestPayerPhone: true },
                });

                expect(methodDataRequest.allowedPaymentMethods[0].parameters).toMatchObject({
                    billingAddressRequired: true,
                    billingAddressParameters: { format: 'FULL', phoneNumberRequired: true },
                });
            });

            it('should require a minimal billing address when only the payer name is requested', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, requestPayerName: true },
                });

                expect(methodDataRequest.allowedPaymentMethods[0].parameters).toMatchObject({
                    billingAddressRequired: true,
                    billingAddressParameters: { format: 'MIN', phoneNumberRequired: false },
                });
            });

            it('should not require a billing address when no payer field is requested', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData(androidMethodData);

                expect(methodDataRequest.allowedPaymentMethods[0].parameters).not.toHaveProperty('billingAddressRequired');
            });

            it('should serialize the supported countries as the Google Pay allowed issuer country codes', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, supportedCountries: ['US', 'GB'] },
                });

                expect(methodDataRequest.allowedPaymentMethods[0].parameters.allowedIssuerCountryCodes).toStrictEqual([
                    'US',
                    'GB',
                ]);
                expect(methodDataRequest).not.toHaveProperty('supportedCountries');
            });

            it('should not serialize missing or empty supported countries', async () => {
                expect.hasAssertions();

                const withoutSupportedCountries = await getSerializedAndroidMethodData(androidMethodData);
                const withEmptySupportedCountries = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, supportedCountries: [] },
                });

                expect(withoutSupportedCountries.allowedPaymentMethods[0].parameters).not.toHaveProperty(
                    'allowedIssuerCountryCodes'
                );
                expect(withEmptySupportedCountries.allowedPaymentMethods[0].parameters).not.toHaveProperty(
                    'allowedIssuerCountryCodes'
                );
            });

            it('should serialize a direct tokenization specification', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    supportedMethods: PaymentMethodNameEnum.AndroidPay,
                    data: {
                        currencyCode: 'USD',
                        countryCode: 'US',
                        supportedNetworks: [SupportedNetworkEnum.Visa],
                        environment: EnvironmentEnum.TEST,
                        directConfig: { protocolVersion: 'ECv2', publicKey: 'testPublicKey' },
                    },
                });

                expect(methodDataRequest.allowedPaymentMethods[0].tokenizationSpecification).toStrictEqual({
                    parameters: { protocolVersion: 'ECv2', publicKey: 'testPublicKey' },
                    type: AndroidPaymentMethodTokenizationType.DIRECT,
                });
            });

            it('should require the payer email when requestPayerEmail is set', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, requestPayerEmail: true },
                });

                expect(methodDataRequest.emailRequired).toBe(true);
            });

            it('should require the shipping address when requestShipping is set', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedAndroidMethodData({
                    ...androidMethodData,
                    data: { ...androidMethodData.data, requestShipping: true, requestPayerPhone: true },
                });

                expect(methodDataRequest.shippingAddressRequired).toBe(true);
                expect(methodDataRequest.shippingAddressParameters).toStrictEqual({ phoneNumberRequired: true });
            });
        });

        describe('callback intents serialization', () => {
            const shippingMethodData: AndroidPaymentMethodDataInterface = {
                ...androidMethodData,
                data: { ...androidMethodData.data, requestShipping: true },
            };
            const shippingDetails: PaymentDetailsInit = {
                ...paymentDetails,
                displayItems: [{ label: 'Order', amount: { currency: 'USD', value: '10.00' } }],
                shippingOptions: [{ id: 'standard', label: 'Standard', amount: { currency: 'USD', value: '0.00' } }],
            };

            const getShownMethodData = async (request: PaymentRequest): Promise<AndroidPaymentDataRequest> => {
                vi.mocked(NativePayments.show).mockRejectedValue(new Error('closed'));

                await request.show().catch(emptyFn);

                const [[, shownMethodData]] = vi.mocked(NativePayments.show).mock.calls;

                return castTo<AndroidPaymentDataRequest>(JSON.parse(shownMethodData));
            };

            it('should show the issuer countries the request was constructed with', async () => {
                expect.hasAssertions();

                const supportedCountries = ['US'];
                const request = new PaymentRequest(
                    [{ ...androidMethodData, data: { ...androidMethodData.data, supportedCountries } }],
                    paymentDetails
                );
                supportedCountries.splice(0, 1, 'GB');

                const methodDataRequest = await getShownMethodData(request);

                expect(methodDataRequest.allowedPaymentMethods[0].parameters.allowedIssuerCountryCodes).toStrictEqual([
                    'US',
                ]);
            });

            it('should show the base request when no change listener is registered', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getShownMethodData(
                    new PaymentRequest([shippingMethodData], shippingDetails)
                );

                expect(methodDataRequest).not.toHaveProperty('callbackIntents');
                expect(methodDataRequest.transactionInfo).not.toHaveProperty('displayItems');
                expect(registerAndroidChangeEventsTask).not.toHaveBeenCalled();
            });

            it('should opt the shown request into the callback intents of the registered shipping listeners', async () => {
                expect.hasAssertions();

                const request = new PaymentRequest([shippingMethodData], shippingDetails);
                request.addEventListener('shippingaddresschange', emptyFn);
                request.addEventListener('shippingoptionchange', emptyFn);

                const methodDataRequest = await getShownMethodData(request);

                expect(methodDataRequest.callbackIntents).toStrictEqual([
                    'PAYMENT_AUTHORIZATION',
                    'SHIPPING_ADDRESS',
                    'SHIPPING_OPTION',
                ]);
                expect(methodDataRequest.shippingOptionRequired).toBe(true);
                expect(methodDataRequest.shippingOptionParameters).toStrictEqual({
                    defaultSelectedOptionId: 'standard',
                    shippingOptions: [{ id: 'standard', label: 'Standard' }],
                });
                expect(methodDataRequest.transactionInfo?.displayItems).toStrictEqual([
                    { label: 'Order', price: '10.00', status: 'FINAL', type: 'LINE_ITEM' },
                ]);
                expect(registerAndroidChangeEventsTask).toHaveBeenCalledWith();
            });

            it('should skip the shipping option intent when the request has no shipping options', async () => {
                expect.hasAssertions();

                const request = new PaymentRequest([shippingMethodData], paymentDetails);
                request.addEventListener('shippingoptionchange', emptyFn);
                request.addEventListener('shippingaddresschange', emptyFn);

                const methodDataRequest = await getShownMethodData(request);

                expect(methodDataRequest.callbackIntents).toStrictEqual(['PAYMENT_AUTHORIZATION', 'SHIPPING_ADDRESS']);
                expect(methodDataRequest).not.toHaveProperty('shippingOptionParameters');
            });

            it('should keep canMakePayment on the base request even with active listeners', async () => {
                expect.hasAssertions();

                vi.mocked(NativePayments.canMakePayments).mockResolvedValue(true);
                const request = new PaymentRequest([shippingMethodData], shippingDetails);
                request.addEventListener('shippingaddresschange', emptyFn);

                await request.canMakePayment();

                const [[serializedMethodData]] = vi.mocked(NativePayments.canMakePayments).mock.calls;

                expect(JSON.parse(serializedMethodData)).not.toHaveProperty('callbackIntents');
            });
        });
    });

    describe('PaymentRequest on iOS', () => {
        const iosMethodData: IosPaymentMethodDataInterface = {
            supportedMethods: PaymentMethodNameEnum.ApplePay,
            data: {
                requestBillingAddress: true,
                requestPayerEmail: true,
                requestPayerName: true,
                requestPayerPhone: true,
                requestShipping: true,
                currencyCode: 'USD',
                countryCode: 'US',
                merchantIdentifier: 'merchant.com.example',
                supportedNetworks: [SupportedNetworkEnum.Visa, SupportedNetworkEnum.Mastercard],
            },
        };

        const getSerializedIosMethodData = async (
            requestMethodData: IosPaymentMethodDataInterface
        ): Promise<IosPaymentDataRequest> => {
            vi.mocked(NativePayments.canMakePayments).mockClear().mockResolvedValue(true);

            await new PaymentRequest([requestMethodData], paymentDetails).canMakePayment();

            const [[serializedMethodData]] = vi.mocked(NativePayments.canMakePayments).mock.calls;

            return castTo<IosPaymentDataRequest>(JSON.parse(serializedMethodData));
        };

        beforeEach(() => {
            Platform.OS = 'ios';
        });

        it('serializes Himyan and Jaywan alongside existing Apple Pay networks in request order', async () => {
            expect.hasAssertions();

            const supportedNetworks = [SupportedNetworkEnum.Himyan, SupportedNetworkEnum.Visa, SupportedNetworkEnum.Jaywan];
            const data = await getSerializedIosMethodData({
                ...iosMethodData,
                data: { ...iosMethodData.data, supportedNetworks },
            });

            expect(data.supportedNetworks).toStrictEqual<unknown>([
                'PKPaymentNetworkHimyan',
                'PKPaymentNetworkVisa',
                'PKPaymentNetworkJaywan',
            ]);
        });

        it('should initialize with the correct id', () => {
            expect.assertions(2);

            const request = new PaymentRequest([iosMethodData], paymentDetails);

            expect(request.id).toBeDefined();
            expect(request.state).toBe('created');
        });

        it('should throw when `canMakePayment` is called in invalid state', async () => {
            expect.assertions(1);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'closed';

            await expect(request.canMakePayment()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it('should return true from `canMakePayment` when valid', async () => {
            expect.assertions(2);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            vi.mocked(NativePayments.canMakePayments).mockResolvedValue(true);

            const result = await request.canMakePayment();

            expect(NativePayments.canMakePayments).toHaveBeenCalledWith(expect.any(String), {});
            expect(result).toBe(true);
        });

        it('should throw when `hasEnrolledInstrument` is called in invalid state', async () => {
            expect.hasAssertions();

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'closed';

            await expect(request.hasEnrolledInstrument()).rejects.toThrow(
                new DOMException(PaymentsErrorEnum.InvalidStateError)
            );
        });

        it('should return true from `hasEnrolledInstrument` when valid', async () => {
            expect.hasAssertions();

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            vi.mocked(NativePayments.hasEnrolledInstrument).mockResolvedValue(true);

            const result = await request.hasEnrolledInstrument();

            expect(NativePayments.hasEnrolledInstrument).toHaveBeenCalledWith(expect.any(String), {});
            expect(result).toBe(true);
        });

        it('should throw when `show` is called in invalid state', async () => {
            expect.assertions(1);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'closed';

            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it('should throw when NativePayments.show rejects', async () => {
            expect.assertions(2);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'created';
            vi.mocked(NativePayments.show).mockRejectedValue(new DOMException(PaymentsErrorEnum.NotAllowedError));

            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.NotAllowedError));
            expect(NativePayments.show).toHaveBeenCalledWith(request.id, expect.any(String), expect.any(Object));
        });

        it('should throw when `NativePayments.show` returns invalid data', async () => {
            expect.assertions(1);

            vi.mocked(NativePayments.show).mockResolvedValue(`...`);
            const expectedError = new PaymentsError(`Failed parsing PaymentRequest details`);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'created';

            await expect(request.show()).rejects.toThrow(expectedError);
        });

        it('should call NativePayments.show and resolve correctly', async () => {
            expect.assertions(3);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'created';
            vi.mocked(NativePayments.show).mockResolvedValue(
                JSON.stringify({
                    billingContact: {
                        postalAddress: {
                            street: '1 Infinite Loop',
                            city: 'Cupertino',
                            state: 'CA',
                            postalCode: '95014',
                            country: 'USA',
                            ISOCountryCode: 'US',
                            subAdministrativeArea: '',
                            subLocality: '',
                        },
                    },
                    shippingContact: {
                        name: {
                            givenName: 'John',
                            familyName: 'Doe',
                            middleName: '',
                            namePrefix: '',
                            nameSuffix: '',
                            nickname: '',
                        },
                        emailAddress: 'johndoe@example.com',
                        phoneNumber: { stringValue: '+1-555-555-5555' },
                        postalAddress: {
                            street: '1 Infinite Loop',
                            city: 'Cupertino',
                            state: 'CA',
                            postalCode: '95014',
                            country: 'USA',
                            ISOCountryCode: 'US',
                            subAdministrativeArea: '',
                            subLocality: '',
                        },
                    },
                    shippingMethod: {
                        identifier: 'standard',
                        detail: 'Standard Shipping (3-5 business days)',
                    },
                    token: {
                        paymentData: JSON.stringify({
                            version: 'EC_v1',
                            data: 'enHx9XCGOPE...',
                            signature: 'abcd1234...',
                            header: {
                                ephemeralPublicKey: 'AbCdEf...',
                                publicKeyHash: 'gHiJkL...',
                                transactionId: 'txn01',
                            },
                        }),
                        paymentMethod: {
                            displayName: 'Visa',
                            network: 'Visa',
                            type: IosPKPaymentMethodType.PKPaymentMethodTypeDebit,
                        },
                        transactionIdentifier: 'txn123456789',
                    },
                })
            );

            const result = await request.show();

            expect(NativePayments.show).toHaveBeenCalledWith(request.id, expect.any(String), expect.any(Object));
            expect(result).toBeDefined();
            expect(request.state).toBe<unknown>('closed');
        });

        it('should throw when `abort` is called in invalid state', async () => {
            expect.assertions(1);

            const request = new PaymentRequest([iosMethodData], paymentDetails);

            await expect(request.abort()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it('should throw when `NativePayments.abort` rejects', async () => {
            expect.assertions(1);

            const expectedError = new PaymentsError(`Failed aborting PaymentRequest`);
            vi.mocked(NativePayments.abort).mockRejectedValue(expectedError);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'interactive';

            await expect(request.abort()).rejects.toThrow(expectedError);
        });

        it('should call NativePayments.abort and reject correctly when aborted', async () => {
            expect.assertions(2);

            const request = new PaymentRequest([iosMethodData], paymentDetails);
            request.state = 'interactive';
            vi.mocked(NativePayments.abort).mockResolvedValue(undefined);

            await request.abort();

            expect(NativePayments.abort).toHaveBeenCalledWith();
            expect(request.state).toBe<unknown>('closed');
        });

        it('should throw NotSupportedError if platform payment method is not found', () => {
            expect.assertions(1);

            const invalidMethodData = castTo<PaymentMethodData[]>([
                {
                    supportedMethods: 'unsupported-method',
                    data: {},
                },
            ]);

            expect(() => new PaymentRequest(invalidMethodData, paymentDetails)).toThrow(
                new DOMException(PaymentsErrorEnum.NotSupportedError)
            );
        });

        it('should throw when Android methodData combines checkoutOption COMPLETE_IMMEDIATE_PURCHASE with non-FINAL totalPriceStatus', () => {
            expect.assertions(1);

            const invalidAndroidMethodData: AndroidPaymentMethodDataInterface = {
                supportedMethods: PaymentMethodNameEnum.AndroidPay,
                data: {
                    currencyCode: 'USD',
                    countryCode: 'US',
                    supportedNetworks: [SupportedNetworkEnum.Visa],
                    environment: EnvironmentEnum.TEST,
                    gatewayConfig: {
                        gateway: 'exampleGateway',
                        gatewayMerchantId: 'exampleMerchantId',
                    },
                    checkoutOption: 'COMPLETE_IMMEDIATE_PURCHASE',
                    totalPriceStatus: 'ESTIMATED',
                },
            };

            expect(() => new PaymentRequest([iosMethodData, invalidAndroidMethodData], paymentDetails)).toThrow(
                new ConstructorError(`checkoutOption 'COMPLETE_IMMEDIATE_PURCHASE' requires totalPriceStatus 'FINAL'`)
            );
        });
        describe('couponCode serialization', () => {
            it('should serialize the prefilled coupon code', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: { ...iosMethodData.data, couponCode: 'SALE10' },
                });

                expect(methodDataRequest.couponCode).toBe('SALE10');
            });

            it('should not serialize a missing or empty coupon code', async () => {
                expect.hasAssertions();

                const withoutCouponCode = await getSerializedIosMethodData(iosMethodData);
                const withEmptyCouponCode = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: { ...iosMethodData.data, couponCode: '' },
                });

                expect(withoutCouponCode).not.toHaveProperty('couponCode');
                expect(withEmptyCouponCode).not.toHaveProperty('couponCode');
            });
        });

        describe('platform method data serialization', () => {
            it('should serialize the provided merchant capabilities instead of the defaults', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: {
                        ...iosMethodData.data,
                        merchantCapabilities: [IosPKMerchantCapability.PKMerchantCapabilityEMV],
                    },
                });

                expect(methodDataRequest.merchantCapabilities).toStrictEqual([
                    IosPKMerchantCapability.PKMerchantCapabilityEMV,
                ]);
            });

            it('should serialize the default merchant capabilities when none are provided', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData(iosMethodData);

                expect(methodDataRequest.merchantCapabilities).toStrictEqual([
                    IosPKMerchantCapability.PKMerchantCapability3DS,
                    IosPKMerchantCapability.PKMerchantCapabilityDebit,
                    IosPKMerchantCapability.PKMerchantCapabilityCredit,
                ]);
            });

            it('should serialize the provided application data', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: { ...iosMethodData.data, applicationData: 'dGVzdA==' },
                });

                expect(methodDataRequest.applicationData).toBe('dGVzdA==');
            });

            it('should not serialize a missing application data', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData(iosMethodData);

                expect(methodDataRequest).not.toHaveProperty('applicationData');
            });

            it('should serialize the supported countries', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: { ...iosMethodData.data, supportedCountries: ['US', 'GB'] },
                });

                expect(methodDataRequest.supportedCountries).toStrictEqual(['US', 'GB']);
            });

            it('should not serialize missing or empty supported countries', async () => {
                expect.hasAssertions();

                const withoutSupportedCountries = await getSerializedIosMethodData(iosMethodData);
                const withEmptySupportedCountries = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: { ...iosMethodData.data, supportedCountries: [] },
                });

                expect(withoutSupportedCountries).not.toHaveProperty('supportedCountries');
                expect(withEmptySupportedCountries).not.toHaveProperty('supportedCountries');
            });

            it('should exclude the postal address from the required shipping fields when shipping is not requested', async () => {
                expect.hasAssertions();

                const { requestShipping, ...dataWithoutShipping } = iosMethodData.data;
                const methodDataRequest = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: dataWithoutShipping,
                });

                expect(methodDataRequest.requiredShippingContactFields).toStrictEqual([
                    IOSPKContactField.PKContactFieldEmailAddress,
                    IOSPKContactField.PKContactFieldName,
                    IOSPKContactField.PKContactFieldPhoneNumber,
                ]);
            });

            it('should serialize the provided shippingType', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData({
                    ...iosMethodData,
                    data: { ...iosMethodData.data, shippingType: PaymentShippingTypeEnum.Pickup },
                });

                expect(methodDataRequest.shippingType).toBe(PaymentShippingTypeEnum.Pickup);
            });

            it('should not serialize a missing shippingType', async () => {
                expect.hasAssertions();

                const methodDataRequest = await getSerializedIosMethodData(iosMethodData);

                expect(methodDataRequest).not.toHaveProperty('shippingType');
            });
        });

        it('should reject `show` with a PaymentsError when native rejects with a non-error reason', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockRejectedValue('sheet dismissed');

            const request = new PaymentRequest([iosMethodData], { ...paymentDetails });

            await expect(request.show()).rejects.toThrow(new PaymentsError(`Failed showing PaymentRequest`));
        });
    });

    describe('payment change events', () => {
        interface FakeSubscriptionInterface {
            handler: (payload: PaymentRequestEventPayloadInterface) => void;
            removed: boolean;
            type: string;
        }

        const eventsMethodData: IosPaymentMethodDataInterface = {
            supportedMethods: PaymentMethodNameEnum.ApplePay,
            data: {
                requestShipping: true,
                currencyCode: 'USD',
                countryCode: 'US',
                merchantIdentifier: 'merchant.com.example',
                supportedNetworks: [SupportedNetworkEnum.Visa],
            },
        };
        const initialTotal: PaymentItem = { label: 'Total', amount: { currency: 'USD', value: '10.00' } };
        const updatedTotal: PaymentItem = { label: 'Total', amount: { currency: 'USD', value: '25.00' } };
        const displayItem: PaymentItem = { label: 'Shipping', amount: { currency: 'USD', value: '5.00' } };
        const shippingOption: PaymentShippingOption = {
            id: 'express',
            label: 'Express',
            amount: { currency: 'USD', value: '5.00' },
            selected: true,
        };
        const address: PaymentResponseAddressInterface = {
            address1: '1 Infinite Loop',
            address2: 'Cupertino',
            address3: 'CA',
            administrativeArea: '',
            countryCode: 'US',
            locality: '',
            postalCode: '95014',
            sortingCode: '',
        };
        const acceptedPayment = JSON.stringify({ token: {} });

        const warnMock = vi.spyOn(console, 'warn').mockImplementation(emptyFn);
        const optionalNativePayments = NativePayments as {
            setActiveEvents?: unknown;
            updatePaymentDetails?: unknown;
        };

        let subscriptions: FakeSubscriptionInterface[] = [];
        let resolveNativeUpdate: () => void = emptyFn;
        let nativeUpdate = Promise.resolve();

        const armNativeUpdate = (): void => {
            nativeUpdate = new Promise<void>(resolve => {
                resolveNativeUpdate = resolve;
            });
        };

        const createRequest = (): PaymentRequest => new PaymentRequest([eventsMethodData], { total: initialTotal });

        const createInteractiveRequest = (): PaymentRequest => {
            const request = createRequest();
            request.state = 'interactive';

            return request;
        };

        const emitNativeEvent = (type: PaymentRequestEventType, payload: PaymentRequestEventPayloadInterface): void => {
            subscriptions
                .filter(subscription => subscription.type === type && !subscription.removed)
                .forEach(subscription => {
                    subscription.handler(payload);
                });
        };

        const emitNativeEventRacingRemoval = (
            type: PaymentRequestEventType,
            payload: PaymentRequestEventPayloadInterface
        ): void => {
            subscriptions
                .filter(subscription => subscription.type === type)
                .forEach(subscription => {
                    subscription.handler(payload);
                });
        };

        const flushEventLoop = async (): Promise<void> => {
            await vi.advanceTimersByTimeAsync(0);
        };

        beforeEach(() => {
            vi.useFakeTimers();
            Platform.OS = 'ios';
            subscriptions = [];
            armNativeUpdate();
            warnMock.mockClear();

            vi.mocked(getNativePaymentsEventEmitter).mockReturnValue(
                castTo<NativeEventEmitter>({
                    addListener: (type: string, handler: (payload: PaymentRequestEventPayloadInterface) => void) => {
                        const subscription: FakeSubscriptionInterface = { handler, removed: false, type };
                        subscriptions.push(subscription);

                        return {
                            remove: () => {
                                subscription.removed = true;
                            },
                        };
                    },
                })
            );

            updatePaymentDetailsMock.mockImplementation(async () => {
                resolveNativeUpdate();
            });
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should subscribe to the native event and declare the active event types for the request', () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            request.addEventListener('shippingaddresschange', emptyFn);

            expect(subscriptions).toHaveLength(1);
            expect(setActiveEventsMock).toHaveBeenCalledWith(request.id, ['shippingaddresschange']);
        });

        it('should echo the event id of the answered event back to native', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: updatedTotal });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, eventId: 7, shippingAddress: address });
            await nativeUpdate;
            await flushEventLoop();

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventId: 7, eventName: 'shippingaddresschange', requestId: request.id, total: updatedTotal },
                [],
                []
            );
        });

        it('should echo the event id of an event arriving while another one is processed', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', emptyFn);
            request.updating = true;

            emitNativeEvent('shippingaddresschange', { requestId: request.id, eventId: 9, shippingAddress: address });
            await nativeUpdate;
            await flushEventLoop();

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventId: 9, eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should apply the details passed to updateWith and send them to native', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: updatedTotal, displayItems: [displayItem], shippingOptions: [shippingOption] });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;
            await flushEventLoop();

            expect(request.shippingAddress).toStrictEqual(address);
            expect(request.details.total).toStrictEqual(updatedTotal);
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: updatedTotal },
                [displayItem],
                [shippingOption]
            );
        });

        it('should apply the updated details only after native accepted them', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            let totalWhileUpdating: Maybe<PaymentItem> = null;

            updatePaymentDetailsMock.mockImplementation(async () => {
                totalWhileUpdating = request.details.total;
                resolveNativeUpdate();
            });

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: updatedTotal });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;
            await flushEventLoop();

            expect(totalWhileUpdating).toStrictEqual<unknown>(initialTotal);
            expect(request.details.total).toStrictEqual(updatedTotal);
        });

        it('should keep the current details when native did not accept the update', async () => {
            expect.hasAssertions();

            updatePaymentDetailsMock.mockImplementation(async () => {
                resolveNativeUpdate();

                throw new Error('Payment sheet is gone');
            });

            const request = createInteractiveRequest();
            let isFirstEvent = true;

            request.addEventListener('shippingaddresschange', event => {
                if (isFirstEvent) {
                    isFirstEvent = false;
                    event.updateWith({ total: updatedTotal, displayItems: [displayItem] });
                }
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;
            await flushEventLoop();

            expect(request.details.total).toStrictEqual(initialTotal);
            expect(request.details.displayItems).toBeUndefined();

            armNativeUpdate();
            updatePaymentDetailsMock.mockImplementation(async () => {
                resolveNativeUpdate();
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(updatePaymentDetailsMock).toHaveBeenLastCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should keep the current total when the update only replaces the display items', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ displayItems: [displayItem] });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [displayItem],
                []
            );
        });

        it('should await an asynchronous listener before responding to native', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            let updatingWhileListening = false;

            request.addEventListener('shippingoptionchange', async event => {
                updatingWhileListening = request.updating;

                await wait(10);

                event.updateWith({ total: updatedTotal });
            });

            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await vi.advanceTimersByTimeAsync(10);
            await nativeUpdate;

            expect(updatingWhileListening).toBe(true);
            expect(request.updating).toBe(false);
            expect(request.shippingOption).toBe('express');
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: updatedTotal },
                [],
                []
            );
        });

        it('should accept a promise of updated details and forward the update error', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith(Promise.resolve({ total: updatedTotal, error: 'We do not ship there' }));
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                {
                    error: 'We do not ship there',
                    eventName: 'shippingaddresschange',
                    requestId: request.id,
                    total: updatedTotal,
                },
                [],
                []
            );
        });

        it('should respond with the unchanged details when the listener does not call updateWith', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            request.addEventListener('couponcodechange', emptyFn);

            emitNativeEvent('couponcodechange', { requestId: request.id, couponCode: 'SALE10' });
            await nativeUpdate;

            expect(request.couponCode).toBe('SALE10');
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'couponcodechange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should respond with the unchanged details when the update never settles', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith(new Promise<PaymentDetailsUpdate>(emptyFn));
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await vi.advanceTimersByTimeAsync(changeEventTimeoutMs);
            await nativeUpdate;

            expect(request.updating).toBe(false);
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should throw InvalidStateError on the second updateWith and keep the first update', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            let secondCallError: unknown = null;

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: updatedTotal });

                try {
                    event.updateWith({ total: initialTotal });
                } catch (error) {
                    secondCallError = error;
                }
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(secondCallError).toStrictEqual(new DOMException(PaymentsErrorEnum.InvalidStateError));
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: updatedTotal },
                [],
                []
            );
        });

        it('should throw InvalidStateError when a listener calls updateWith after the event was answered', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            let lateCallError: unknown = null;
            let lateUpdate: () => void = emptyFn;

            request.addEventListener('shippingaddresschange', event => {
                lateUpdate = () => {
                    try {
                        event.updateWith({ total: updatedTotal });
                    } catch (error) {
                        lateCallError = error;
                    }
                };
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;
            lateUpdate();

            expect(lateCallError).toStrictEqual(new DOMException(PaymentsErrorEnum.InvalidStateError));
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should respond with unchanged details when the listener throws', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', () => {
                throw new Error('Shipping service is down');
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(expect.stringContaining('Shipping service is down'));
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should respond with unchanged details when the updateWith promise rejects', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith(Promise.reject(new Error('Rate lookup failed')));
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(expect.stringContaining('Rate lookup failed'));
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should respond with unchanged details when the updated details are invalid', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: { label: 'Total', amount: { currency: 'USD', value: '-25.00' } } });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(expect.stringContaining('Total amount value should be non-negative'));
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should keep invalid display items away from native and answer with the unchanged details', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({
                    total: updatedTotal,
                    displayItems: [{ label: 'Shipping', amount: { currency: 'USD', value: '5.00.' } }],
                });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(
                expect.stringContaining(`'5.00.' is not a valid amount format for display items`)
            );
            expect(request.details.displayItems).toBeUndefined();
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should keep numeric shipping option amounts away from native and answer with the unchanged details', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingoptionchange', event => {
                event.updateWith({
                    total: updatedTotal,
                    shippingOptions: [
                        { id: 'express', label: 'Express', amount: { currency: 'USD', value: castTo<string>(5) } },
                    ],
                });
            });

            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(
                expect.stringContaining(`'5' is not a valid amount format for shipping options`)
            );
            expect(request.details.shippingOptions).toBeUndefined();
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should keep invalid shipping options away from native and answer with the unchanged details', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingoptionchange', event => {
                event.updateWith({
                    total: updatedTotal,
                    shippingOptions: [{ id: 'express', label: 'Express', amount: { currency: 'USD', value: 'free' } }],
                });
            });

            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(
                expect.stringContaining(`'free' is not a valid amount format for shipping options`)
            );
            expect(request.details.shippingOptions).toBeUndefined();
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should resolve show() normally when a listener answered with invalid details', async () => {
            expect.hasAssertions();

            let finishShow: (details: string) => void = emptyFn;
            vi.mocked(NativePayments.show).mockImplementation(
                async () =>
                    new Promise<string>(resolve => {
                        finishShow = resolve;
                    })
            );

            const request = createRequest();
            request.addEventListener('shippingoptionchange', event => {
                event.updateWith({
                    shippingOptions: [{ id: '', label: '', amount: { currency: 'USD', value: '5.00' } }],
                });
            });

            const response = request.show();
            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await nativeUpdate;
            finishShow(acceptedPayment);

            await expect(response).resolves.toBeInstanceOf(IosPaymentResponse);
            expect(request.state).toBe('closed');
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should deliver a PaymentMethodChangeEvent carrying the method name and details', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentMethodChangeEvent) => void>();
            request.addEventListener('paymentmethodchange', listener);

            emitNativeEvent('paymentmethodchange', {
                requestId: request.id,
                methodName: 'https://apple.com/apple-pay',
                methodDetails: { network: 'Visa' },
            });
            await nativeUpdate;

            const [[event]] = listener.mock.calls;

            expect(event).toBeInstanceOf(PaymentMethodChangeEvent);
            expect(event.methodName).toBe('https://apple.com/apple-pay');
            expect(event.methodDetails).toStrictEqual({ network: 'Visa' });
        });

        it('should deliver a PaymentMethodChangeEvent with empty defaults when native sends no method data', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentMethodChangeEvent) => void>();
            request.addEventListener('paymentmethodchange', listener);

            emitNativeEvent('paymentmethodchange', { requestId: request.id });
            await nativeUpdate;

            const [[event]] = listener.mock.calls;

            expect(event.methodName).toBe('');
            expect(event.methodDetails).toBeNull();
        });

        it('should ignore events addressed to another payment request', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const otherRequest = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            const otherListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', listener);
            otherRequest.addEventListener('shippingaddresschange', otherListener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(listener).toHaveBeenCalledTimes(1);
            expect(otherListener).not.toHaveBeenCalled();
            expect(updatePaymentDetailsMock).toHaveBeenCalledTimes(1);
        });

        it('should route interleaved events of two concurrent requests to their own listeners only', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const otherRequest = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            const otherListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingoptionchange', listener);
            otherRequest.addEventListener('shippingoptionchange', otherListener);

            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await nativeUpdate;

            armNativeUpdate();
            emitNativeEvent('shippingoptionchange', { requestId: otherRequest.id, shippingOption: 'standard' });
            await nativeUpdate;

            armNativeUpdate();
            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'ground' });
            await nativeUpdate;

            expect(listener).toHaveBeenCalledTimes(2);
            expect(otherListener).toHaveBeenCalledTimes(1);
            expect(request.shippingOption).toBe('ground');
            expect(otherRequest.shippingOption).toBe('standard');
            expect(updatePaymentDetailsMock.mock.calls.map(([update]) => update.requestId)).toStrictEqual([
                request.id,
                otherRequest.id,
                request.id,
            ]);
        });

        it('should ignore events when the request is no longer interactive', async () => {
            expect.hasAssertions();

            const request = createRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            request.addEventListener('shippingaddresschange', listener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await flushEventLoop();

            expect(listener).not.toHaveBeenCalled();
            expect(updatePaymentDetailsMock).not.toHaveBeenCalled();
        });

        it('should answer an event arriving while another one is still processed without dispatching it', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const listener = vi.fn(async (event: PaymentRequestUpdateEvent) => {
                await wait(10);

                event.updateWith({ total: updatedTotal });
            });

            request.addEventListener('shippingoptionchange', listener);

            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'standard' });
            await vi.advanceTimersByTimeAsync(10);

            expect(listener).toHaveBeenCalledTimes(1);
            expect(updatePaymentDetailsMock).toHaveBeenNthCalledWith(
                1,
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: initialTotal },
                [],
                []
            );
            expect(updatePaymentDetailsMock).toHaveBeenNthCalledWith(
                2,
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: updatedTotal },
                [],
                []
            );
        });

        it('should track the selection of an event that was answered without being dispatched', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingoptionchange', async (event: PaymentRequestUpdateEvent) => {
                await wait(10);

                event.updateWith({ total: updatedTotal });
            });

            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'standard' });
            await vi.advanceTimersByTimeAsync(10);

            expect(request.shippingOption).toBe('standard');
            expect(updatePaymentDetailsMock).toHaveBeenNthCalledWith(
                1,
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should deliver the event to every listener registered for the type', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const firstListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            const secondListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', firstListener);
            request.addEventListener('shippingaddresschange', secondListener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(firstListener).toHaveBeenCalledTimes(1);
            expect(secondListener).toHaveBeenCalledTimes(1);
            expect(subscriptions).toHaveLength(1);
            expect(updatePaymentDetailsMock).toHaveBeenCalledTimes(1);
        });

        it('should register the same listener only once for the same event type', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', listener);
            request.addEventListener('shippingaddresschange', listener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(listener).toHaveBeenCalledTimes(1);
            expect(setActiveEventsMock).toHaveBeenCalledTimes(1);
        });

        it('should keep exactly one native subscription per event type across registration churn', () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const firstListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            const secondListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', firstListener);
            request.addEventListener('shippingaddresschange', firstListener);
            request.addEventListener('shippingaddresschange', secondListener);
            request.removeEventListener('shippingaddresschange', firstListener);
            request.removeEventListener('shippingaddresschange', secondListener);
            request.addEventListener('shippingaddresschange', firstListener);

            expect(subscriptions.filter(subscription => !subscription.removed)).toHaveLength(1);
            expect(setActiveEventsMock.mock.calls).toStrictEqual([
                [request.id, ['shippingaddresschange']],
                [request.id, []],
                [request.id, ['shippingaddresschange']],
            ]);
        });

        it('should drop only the removed event type from the native handshake while interactive', () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const addressListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            const optionListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', addressListener);
            request.addEventListener('shippingoptionchange', optionListener);
            request.removeEventListener('shippingoptionchange', optionListener);

            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, ['shippingaddresschange']);
            expect(
                subscriptions.filter(subscription => !subscription.removed).map(subscription => subscription.type)
            ).toStrictEqual(['shippingaddresschange']);
        });

        it('should stop delivering the event to the remaining listeners once one of them answered', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const skippedListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: updatedTotal });
            });
            request.addEventListener('shippingaddresschange', skippedListener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(skippedListener).not.toHaveBeenCalled();
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: updatedTotal },
                [],
                []
            );
        });

        it('should keep delivering the event to the remaining listeners when one of them throws', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();

            request.addEventListener('shippingaddresschange', () => {
                throw new Error('Analytics is down');
            });
            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ total: updatedTotal });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(warnMock).toHaveBeenCalledWith(expect.stringContaining('Analytics is down'));
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: updatedTotal },
                [],
                []
            );
        });

        it('should stop delivering events after the last listener was removed', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', listener);
            request.removeEventListener('shippingaddresschange', listener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await flushEventLoop();

            expect(listener).not.toHaveBeenCalled();
            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, []);
        });

        it('should keep the registration when removing a listener that was never registered', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', listener);
            request.removeEventListener('shippingaddresschange', emptyFn);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(listener).toHaveBeenCalledTimes(1);
            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, ['shippingaddresschange']);
        });

        it('should keep the subscription when only one of the registered listeners is removed', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const removedListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            const keptListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

            request.addEventListener('shippingaddresschange', removedListener);
            request.addEventListener('shippingaddresschange', keptListener);
            request.removeEventListener('shippingaddresschange', removedListener);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(removedListener).not.toHaveBeenCalled();
            expect(keptListener).toHaveBeenCalledTimes(1);
            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, ['shippingaddresschange']);
        });

        it('should do nothing when removing a listener of an event type without registrations', () => {
            expect.hasAssertions();

            createInteractiveRequest().removeEventListener('couponcodechange', emptyFn);

            expect(setActiveEventsMock).not.toHaveBeenCalled();
        });

        it('should warn instead of failing when the native update rejects', async () => {
            expect.hasAssertions();

            updatePaymentDetailsMock.mockImplementation(async () => {
                resolveNativeUpdate();

                throw new Error('Payment sheet is gone');
            });

            const request = createInteractiveRequest();
            request.addEventListener('shippingaddresschange', emptyFn);

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;
            await flushEventLoop();

            expect(warnMock).toHaveBeenCalledWith(expect.stringContaining('Payment sheet is gone'));
            expect(request.updating).toBe(false);
        });

        it('should declare the active event types before the payment sheet is shown', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockResolvedValue(acceptedPayment);

            const request = createRequest();
            request.addEventListener('shippingaddresschange', emptyFn);

            await request.show();

            const [showOrder] = vi.mocked(NativePayments.show).mock.invocationCallOrder;
            const syncsBeforeShow = setActiveEventsMock.mock.invocationCallOrder.filter(order => order < showOrder);

            expect(setActiveEventsMock).toHaveBeenCalledWith(request.id, ['shippingaddresschange']);
            expect(syncsBeforeShow).toHaveLength(2);
        });

        it('should remove all subscriptions when show resolves', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockResolvedValue(acceptedPayment);

            const request = createRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            request.addEventListener('shippingaddresschange', listener);

            await request.show();

            emitNativeEventRacingRemoval('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await flushEventLoop();

            expect(subscriptions.every(subscription => subscription.removed)).toBe(true);
            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, []);
            expect(listener).not.toHaveBeenCalled();
            expect(updatePaymentDetailsMock).not.toHaveBeenCalled();
        });

        it.each(['E_CANCELLED_BY_USER', 'payment_error'])(
            'should reject show() with an AbortError DOMException when native cancels with %s',
            async code => {
                expect.hasAssertions();

                const cancellation = Object.assign(new Error('canceled'), { code });
                vi.mocked(NativePayments.show).mockRejectedValue(cancellation);

                const request = createRequest();

                await expect(request.show()).rejects.toMatchObject({ name: 'AbortError' });
            }
        );

        it('should name DOMException rejections after their W3C error type', async () => {
            expect.hasAssertions();

            const request = createRequest();

            await expect(request.abort()).rejects.toMatchObject({ name: 'InvalidStateError' });
        });

        it('should remove all subscriptions when show rejects', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockRejectedValue(new DOMException(PaymentsErrorEnum.AbortError));

            const request = createRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            request.addEventListener('shippingaddresschange', listener);

            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.AbortError));

            emitNativeEventRacingRemoval('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await flushEventLoop();

            expect(subscriptions.every(subscription => subscription.removed)).toBe(true);
            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, []);
            expect(listener).not.toHaveBeenCalled();
            expect(updatePaymentDetailsMock).not.toHaveBeenCalled();
        });

        it('should remove all subscriptions and stop dispatching when the request is aborted', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.abort).mockResolvedValue(undefined);

            const request = createInteractiveRequest();
            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            request.addEventListener('shippingaddresschange', listener);

            await request.abort();

            emitNativeEventRacingRemoval('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await flushEventLoop();

            expect(subscriptions.every(subscription => subscription.removed)).toBe(true);
            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, []);
            expect(listener).not.toHaveBeenCalled();
            expect(updatePaymentDetailsMock).not.toHaveBeenCalled();
        });

        it('should drop an in-flight event response once the payment sheet is finished', async () => {
            expect.hasAssertions();

            let finishShow: (details: string) => void = emptyFn;
            vi.mocked(NativePayments.show).mockImplementation(
                async () =>
                    new Promise<string>(resolve => {
                        finishShow = resolve;
                    })
            );

            const request = createRequest();
            request.addEventListener('shippingaddresschange', event => {
                event.updateWith(new Promise<PaymentDetailsUpdate>(emptyFn));
            });

            const response = request.show();
            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await flushEventLoop();

            finishShow(acceptedPayment);
            await response;
            await flushEventLoop();

            expect(updatePaymentDetailsMock).not.toHaveBeenCalled();
            expect(request.updating).toBe(false);
        });

        it('should close the request and reject a second show once the payment sheet settled', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockResolvedValue(acceptedPayment);

            const request = createRequest();
            request.addEventListener('shippingaddresschange', emptyFn);
            await request.show();

            expect(request.state).toBe('closed');
            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
        });

        it('should ignore listener registration once the request is closed', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockResolvedValue(acceptedPayment);

            const request = createRequest();
            await request.show();
            setActiveEventsMock.mockClear();

            const listener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
            request.addEventListener('shippingaddresschange', listener);
            request.removeEventListener('shippingaddresschange', listener);

            expect(subscriptions).toHaveLength(0);
            expect(setActiveEventsMock).not.toHaveBeenCalled();
        });

        it('should reject a second show without replacing the rejecter of the running one', async () => {
            expect.hasAssertions();

            vi.mocked(NativePayments.show).mockResolvedValue(acceptedPayment);

            const request = createRequest();
            const response = request.show();

            await expect(request.show()).rejects.toThrow(new DOMException(PaymentsErrorEnum.InvalidStateError));
            await expect(response).resolves.toBeInstanceOf(IosPaymentResponse);
        });

        it('should show the payment sheet when the native module cannot deliver change events', async () => {
            expect.hasAssertions();

            vi.mocked(getNativePaymentsEventEmitter).mockReturnValue(null);
            vi.mocked(NativePayments.show).mockResolvedValue(acceptedPayment);

            const { setActiveEvents, updatePaymentDetails } = optionalNativePayments;
            delete optionalNativePayments.setActiveEvents;
            delete optionalNativePayments.updatePaymentDetails;

            const request = createRequest();
            request.addEventListener('shippingaddresschange', emptyFn);
            request.addEventListener('paymentmethodchange', emptyFn);

            await expect(request.show()).resolves.toBeInstanceOf(IosPaymentResponse);
            expect(subscriptions).toHaveLength(0);

            Object.assign(optionalNativePayments, { setActiveEvents, updatePaymentDetails });
        });

        it('should forward a field level shipping address error to native', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const error = {
                type: PaymentUpdateErrorTypeEnum.ShippingAddressField,
                key: PaymentAddressFieldEnum.PostalCode,
                message: 'We do not ship to this postal code',
            } as const;

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ error });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error, eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should forward a field level payer contact error to native', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const error = {
                type: PaymentUpdateErrorTypeEnum.ContactField,
                field: PaymentContactFieldEnum.Email,
                message: 'We cannot deliver a receipt to this address',
            } as const;

            request.addEventListener('shippingaddresschange', event => {
                event.updateWith({ error });
            });

            emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
            await nativeUpdate;

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error, eventName: 'shippingaddresschange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should forward an expired coupon code error to native', async () => {
            expect.hasAssertions();

            const request = createInteractiveRequest();
            const error = {
                type: PaymentUpdateErrorTypeEnum.CouponCode,
                expired: true,
                message: 'SALE10 expired last week',
            } as const;

            request.addEventListener('couponcodechange', event => {
                event.updateWith({ error });
            });

            emitNativeEvent('couponcodechange', { requestId: request.id, couponCode: 'SALE10' });
            await nativeUpdate;

            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error, eventName: 'couponcodechange', requestId: request.id, total: initialTotal },
                [],
                []
            );
        });

        it('should pass the pending flag of a display item and of the total to native', async () => {
            expect.hasAssertions();

            let finishShow: (details: string) => void = emptyFn;
            vi.mocked(NativePayments.show).mockImplementation(
                async () =>
                    new Promise<string>(resolve => {
                        finishShow = resolve;
                    })
            );

            const pendingTotal: PaymentItem = { ...updatedTotal, pending: true };
            const pendingItem: PaymentItem = { ...displayItem, pending: true };

            const request = new PaymentRequest([eventsMethodData], {
                total: initialTotal,
                displayItems: [pendingItem],
            });
            request.addEventListener('shippingoptionchange', event => {
                event.updateWith({ total: pendingTotal, displayItems: [pendingItem] });
            });

            const response = request.show();
            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await nativeUpdate;
            finishShow(acceptedPayment);
            await response;

            const [[, , shownDetails]] = vi.mocked(NativePayments.show).mock.calls;

            expect(castTo<PaymentDetailsInit>(shownDetails).displayItems).toStrictEqual([pendingItem]);
            expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                { error: '', eventName: 'shippingoptionchange', requestId: request.id, total: pendingTotal },
                [pendingItem],
                []
            );
        });

        it('should pass identical shipping options to native from the initial details and from an update', async () => {
            expect.hasAssertions();

            let finishShow: (details: string) => void = emptyFn;
            vi.mocked(NativePayments.show).mockImplementation(
                async () =>
                    new Promise<string>(resolve => {
                        finishShow = resolve;
                    })
            );

            const detailedOption: PaymentShippingOption = {
                id: 'express',
                label: 'Express',
                detail: 'Next business day',
                amount: { currency: 'USD', value: '5.00' },
            };

            const request = new PaymentRequest([eventsMethodData], {
                total: initialTotal,
                shippingOptions: [detailedOption],
            });
            request.addEventListener('shippingoptionchange', event => {
                event.updateWith({ shippingOptions: [detailedOption] });
            });

            const response = request.show();
            emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
            await nativeUpdate;
            finishShow(acceptedPayment);
            await response;

            const [[, , shownDetails]] = vi.mocked(NativePayments.show).mock.calls;
            const [[, , updatedShippingOptions]] = updatePaymentDetailsMock.mock.calls;

            expect(castTo<PaymentDetailsInit>(shownDetails).shippingOptions).toStrictEqual([detailedOption]);
            expect(updatedShippingOptions).toStrictEqual([detailedOption]);
        });

        describe('payment details modifiers', () => {
            const modifierTotal: PaymentItem = { label: 'Discounted total', amount: { currency: 'USD', value: '7.50' } };
            const modifierItem: PaymentItem = { label: 'Loyalty discount', amount: { currency: 'USD', value: '-2.50' } };

            it('should replace the total and append additionalDisplayItems from a matching modifier before show()', async () => {
                expect.hasAssertions();

                let finishShow: (details: string) => void = emptyFn;
                vi.mocked(NativePayments.show).mockImplementation(
                    async () =>
                        new Promise<string>(resolve => {
                            finishShow = resolve;
                        })
                );

                const request = new PaymentRequest([eventsMethodData], {
                    total: initialTotal,
                    displayItems: [displayItem],
                    modifiers: [
                        {
                            supportedMethods: PaymentMethodNameEnum.ApplePay,
                            total: modifierTotal,
                            additionalDisplayItems: [modifierItem],
                        },
                    ],
                });

                const response = request.show();
                finishShow(acceptedPayment);
                await response;

                const [[, , shownDetails]] = vi.mocked(NativePayments.show).mock.calls;

                expect(castTo<PaymentDetailsInit>(shownDetails).total).toStrictEqual(modifierTotal);
                expect(castTo<PaymentDetailsInit>(shownDetails).displayItems).toStrictEqual([displayItem, modifierItem]);
            });

            it('should ignore a modifier for a non-matching payment method on show()', async () => {
                expect.hasAssertions();

                let finishShow: (details: string) => void = emptyFn;
                vi.mocked(NativePayments.show).mockImplementation(
                    async () =>
                        new Promise<string>(resolve => {
                            finishShow = resolve;
                        })
                );

                const request = new PaymentRequest([eventsMethodData], {
                    total: initialTotal,
                    modifiers: [{ supportedMethods: PaymentMethodNameEnum.AndroidPay, total: modifierTotal }],
                });

                const response = request.show();
                finishShow(acceptedPayment);
                await response;

                const [[, , shownDetails]] = vi.mocked(NativePayments.show).mock.calls;

                expect(castTo<PaymentDetailsInit>(shownDetails).total).toStrictEqual(initialTotal);
            });

            it('should apply a matching modifier carried by updateWith before answering native', async () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();

                request.addEventListener('shippingaddresschange', event => {
                    event.updateWith({
                        total: updatedTotal,
                        modifiers: [
                            {
                                supportedMethods: PaymentMethodNameEnum.ApplePay,
                                total: modifierTotal,
                                additionalDisplayItems: [modifierItem],
                            },
                        ],
                    });
                });

                emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
                await nativeUpdate;
                await flushEventLoop();

                expect(request.details.total).toStrictEqual(updatedTotal);
                expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                    { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: modifierTotal },
                    [modifierItem],
                    []
                );
            });

            it('should ignore a modifier for a non-matching payment method carried by updateWith', async () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();

                request.addEventListener('shippingaddresschange', event => {
                    event.updateWith({
                        total: updatedTotal,
                        modifiers: [{ supportedMethods: PaymentMethodNameEnum.AndroidPay, total: modifierTotal }],
                    });
                });

                emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
                await nativeUpdate;

                expect(updatePaymentDetailsMock).toHaveBeenCalledWith(
                    { error: '', eventName: 'shippingaddresschange', requestId: request.id, total: updatedTotal },
                    [],
                    []
                );
            });
        });

        it('should remove a listener registered while the native module could not deliver change events', () => {
            expect.hasAssertions();

            vi.mocked(getNativePaymentsEventEmitter).mockReturnValue(null);

            const request = createInteractiveRequest();
            request.addEventListener('shippingaddresschange', emptyFn);
            request.removeEventListener('shippingaddresschange', emptyFn);

            expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, []);
        });

        describe('attribute-handler event listeners', () => {
            it('should default every attribute handler to null', () => {
                expect.hasAssertions();

                const request = createRequest();

                expect(request.onshippingaddresschange).toBeNull();
                expect(request.onshippingoptionchange).toBeNull();
                expect(request.onpaymentmethodchange).toBeNull();
                expect(request.oncouponcodechange).toBeNull();
            });

            it('should register the assigned handler like an addEventListener listener', () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const handler = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

                request.onshippingaddresschange = handler;

                expect(subscriptions).toHaveLength(1);
                expect(setActiveEventsMock).toHaveBeenCalledWith(request.id, ['shippingaddresschange']);
                expect(request.onshippingaddresschange).toBe(handler);
            });

            it('should replace the previous attribute handler when assigned again', async () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const firstHandler = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
                const secondHandler = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

                request.onshippingoptionchange = firstHandler;
                request.onshippingoptionchange = secondHandler;

                emitNativeEvent('shippingoptionchange', { requestId: request.id, shippingOption: 'express' });
                await nativeUpdate;

                expect(firstHandler).not.toHaveBeenCalled();
                expect(secondHandler).toHaveBeenCalledTimes(1);
                expect(request.onshippingoptionchange).toBe(secondHandler);
                expect(subscriptions.filter(subscription => !subscription.removed)).toHaveLength(1);
            });

            it('should clear the attribute handler and drop the native subscription when assigned null', () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const handler = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

                request.oncouponcodechange = handler;
                request.oncouponcodechange = null;

                expect(request.oncouponcodechange).toBeNull();
                expect(setActiveEventsMock).toHaveBeenLastCalledWith(request.id, []);
            });

            it('should do nothing when assigned null without a previously registered handler', () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();

                request.onshippingaddresschange = null;

                expect(request.onshippingaddresschange).toBeNull();
                expect(subscriptions).toHaveLength(0);
            });

            it('should coexist with listeners registered through addEventListener', async () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const attributeHandler = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
                const addedListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

                request.addEventListener('shippingaddresschange', addedListener);
                request.onshippingaddresschange = attributeHandler;

                emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
                await nativeUpdate;

                expect(addedListener).toHaveBeenCalledTimes(1);
                expect(attributeHandler).toHaveBeenCalledTimes(1);
            });

            it('should register onpaymentmethodchange as a paymentmethodchange listener', () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const handler = vi.fn<(event: PaymentMethodChangeEvent) => void>();

                request.onpaymentmethodchange = handler;

                expect(subscriptions).toHaveLength(1);
                expect(subscriptions[0]?.type).toBe('paymentmethodchange');
                expect(request.onpaymentmethodchange).toBe(handler);
            });

            it('should keep an explicit addEventListener registration alive when the same function is cleared as the attribute handler', async () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const sharedListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

                request.addEventListener('shippingaddresschange', sharedListener);
                request.onshippingaddresschange = sharedListener;
                request.onshippingaddresschange = null;

                emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
                await nativeUpdate;

                expect(sharedListener).toHaveBeenCalledTimes(1);
            });

            it('should keep an explicit addEventListener registration alive when the same function is replaced as the attribute handler', async () => {
                expect.hasAssertions();

                const request = createInteractiveRequest();
                const sharedListener = vi.fn<(event: PaymentRequestUpdateEvent) => void>();
                const replacementHandler = vi.fn<(event: PaymentRequestUpdateEvent) => void>();

                request.addEventListener('shippingaddresschange', sharedListener);
                request.onshippingaddresschange = sharedListener;
                request.onshippingaddresschange = replacementHandler;

                emitNativeEvent('shippingaddresschange', { requestId: request.id, shippingAddress: address });
                await nativeUpdate;

                expect(sharedListener).toHaveBeenCalledTimes(1);
                expect(replacementHandler).toHaveBeenCalledTimes(1);
            });
        });
    });
});
