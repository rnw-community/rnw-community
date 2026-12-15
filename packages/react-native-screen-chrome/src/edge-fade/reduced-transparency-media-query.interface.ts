interface ReducedTransparencyMediaQueryEventInterface {
    readonly matches: boolean;
}

export interface ReducedTransparencyMediaQueryInterface {
    readonly matches: boolean;
    readonly addEventListener: (
        type: 'change',
        listener: (event: ReducedTransparencyMediaQueryEventInterface) => void
    ) => void;
    readonly removeEventListener: (
        type: 'change',
        listener: (event: ReducedTransparencyMediaQueryEventInterface) => void
    ) => void;
}

export interface ReducedTransparencyHostInterface {
    readonly matchMedia: (query: string) => ReducedTransparencyMediaQueryInterface;
}
