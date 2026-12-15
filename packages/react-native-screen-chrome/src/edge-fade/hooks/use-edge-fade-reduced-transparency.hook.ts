import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { isNumber } from '@rnw-community/shared';

const ANDROID_RENDER_EFFECT_API = 31;

const isUnsupportedAndroidApi = (): boolean =>
    Platform.OS === 'android' && isNumber(Platform.Version) && Platform.Version < ANDROID_RENDER_EFFECT_API;

export const useEdgeFadeReducedTransparency = (): boolean => {
    const [isReducedTransparency, setIsReducedTransparency] = useState(false);

    useEffect(() => {
        let isActive = true;

        void AccessibilityInfo.isReduceTransparencyEnabled().then(
            enabled => {
                if (isActive) {
                    setIsReducedTransparency(enabled);
                }

                return void 0;
            },
            () => {
                if (isActive) {
                    setIsReducedTransparency(false);
                }
            }
        );

        const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setIsReducedTransparency);

        return () => {
            isActive = false;
            subscription.remove();
        };
    }, []);

    return isReducedTransparency || isUnsupportedAndroidApi();
};
