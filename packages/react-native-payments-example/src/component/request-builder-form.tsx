import React from 'react';
import { Text, View } from 'react-native';

import { demoStyle } from '../constant/demo-style';

import { SwitchRow } from './switch-row';
import { TextInputRow } from './text-input-row';

import type { RequestOptionsInterface } from '../interface/request-options.interface';
import type { RequestOptionToggleType } from '../type/request-option-toggle.type';
import type { OnEventFn } from '@rnw-community/shared';
import type { ReactNode } from 'react';

interface RequestBuilderFormProps {
    readonly onOptionToggle: OnEventFn<RequestOptionToggleType>;
    readonly onTotalChange: OnEventFn<string>;
    readonly options: RequestOptionsInterface;
}

export const RequestBuilderForm = ({ options, onOptionToggle, onTotalChange }: RequestBuilderFormProps): ReactNode => {
    const toggleRequestShipping = (): void => void onOptionToggle('requestShipping');
    const toggleCoupon = (): void => void onOptionToggle('coupon');
    const toggleAsyncUpdate = (): void => void onOptionToggle('asyncUpdate');
    const toggleShowDisplayItems = (): void => void onOptionToggle('showDisplayItems');
    const toggleRequestBillingAddress = (): void => void onOptionToggle('requestBillingAddress');
    const toggleRequestPayerEmail = (): void => void onOptionToggle('requestPayerEmail');
    const toggleRequestPayerName = (): void => void onOptionToggle('requestPayerName');
    const toggleRequestPayerPhone = (): void => void onOptionToggle('requestPayerPhone');

    return (
        <View style={demoStyle.section}>
            <Text style={demoStyle.title}>Request builder</Text>

            <TextInputRow
                onChangeText={onTotalChange}
                testID="builder-total-input"
                text="total"
                value={options.totalValue}
            />

            <SwitchRow
                onToggle={toggleRequestShipping}
                testID="builder-shipping-toggle"
                text="requestShipping"
                value={options.requestShipping}
            />
            <SwitchRow
                onToggle={toggleCoupon}
                testID="builder-coupon-toggle"
                text="couponCode (iOS)"
                value={options.coupon}
            />
            <SwitchRow
                onToggle={toggleAsyncUpdate}
                testID="builder-async-update-toggle"
                text="async updateWith"
                value={options.asyncUpdate}
            />
            <SwitchRow
                onToggle={toggleShowDisplayItems}
                testID="builder-display-items-toggle"
                text="showDisplayItems"
                value={options.showDisplayItems}
            />
            <SwitchRow
                onToggle={toggleRequestBillingAddress}
                testID="builder-billing-address-toggle"
                text="requestBillingAddress"
                value={options.requestBillingAddress}
            />
            <SwitchRow
                onToggle={toggleRequestPayerEmail}
                testID="builder-payer-email-toggle"
                text="requestPayerEmail"
                value={options.requestPayerEmail}
            />
            <SwitchRow
                onToggle={toggleRequestPayerName}
                testID="builder-payer-name-toggle"
                text="requestPayerName"
                value={options.requestPayerName}
            />
            <SwitchRow
                onToggle={toggleRequestPayerPhone}
                testID="builder-payer-phone-toggle"
                text="requestPayerPhone"
                value={options.requestPayerPhone}
            />
        </View>
    );
};
