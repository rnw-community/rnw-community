import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

const ANDROID_RENDER_EFFECT_API = 31;

const isUnsupportedAndroidApi = (): boolean =>
    Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version < ANDROID_RENDER_EFFECT_API;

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
