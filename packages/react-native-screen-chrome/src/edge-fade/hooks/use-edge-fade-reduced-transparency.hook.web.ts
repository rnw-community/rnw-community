import { useSyncExternalStore } from 'react';

import { emptyFn, isDefined } from '@rnw-community/shared';

import type { ReducedTransparencyHostInterface } from '../reduced-transparency-host.interface';
import type { ReducedTransparencyMediaQueryInterface } from '../reduced-transparency-media-query.interface';

const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';

const hasMatchMedia = (host: object): host is ReducedTransparencyHostInterface =>
    'matchMedia' in host && typeof host.matchMedia === 'function';

const getMediaQueryList = (): ReducedTransparencyMediaQueryInterface | null => {
    const host: object = globalThis;

    return hasMatchMedia(host) ? host.matchMedia(REDUCED_TRANSPARENCY_QUERY) : null;
};

const getSnapshot = (): boolean => getMediaQueryList()?.matches ?? false;

const getServerSnapshot = (): boolean => false;

const subscribe = (onStoreChange: () => void): (() => void) => {
    const mediaQuery = getMediaQueryList();

    if (!isDefined(mediaQuery)) {
        return emptyFn;
    }

    mediaQuery.addEventListener('change', onStoreChange);

    return () => {
        mediaQuery.removeEventListener('change', onStoreChange);
    };
};

export const useEdgeFadeReducedTransparency = (): boolean => useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
