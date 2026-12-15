import { useEffect, useState } from 'react';

import type {
    ReducedTransparencyHostInterface,
    ReducedTransparencyMediaQueryInterface,
} from '../reduced-transparency-media-query.interface';

const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';

const hasMatchMedia = (host: object): host is ReducedTransparencyHostInterface =>
    'matchMedia' in host && typeof host.matchMedia === 'function';

const getMediaQueryList = (): ReducedTransparencyMediaQueryInterface | null => {
    const host: object = globalThis;

    return hasMatchMedia(host) ? host.matchMedia(REDUCED_TRANSPARENCY_QUERY) : null;
};

export const useEdgeFadeReducedTransparency = (): boolean => {
    const [isReducedTransparency, setIsReducedTransparency] = useState(() => getMediaQueryList()?.matches ?? false);

    useEffect(() => {
        const mediaQuery = getMediaQueryList();

        if (mediaQuery === null) {
            return void 0;
        }

        const handleChange = (event: { readonly matches: boolean }): void => {
            setIsReducedTransparency(event.matches);
        };

        mediaQuery.addEventListener('change', handleChange);

        return () => {
            mediaQuery.removeEventListener('change', handleChange);
        };
    }, []);

    return isReducedTransparency;
};
