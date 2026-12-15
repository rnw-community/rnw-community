import type { ReducedTransparencyMediaQueryInterface } from './reduced-transparency-media-query.interface';

export interface ReducedTransparencyHostInterface {
    readonly matchMedia: (query: string) => ReducedTransparencyMediaQueryInterface;
}
