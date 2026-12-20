import { isNotEmptyString } from '@rnw-community/shared';

import type { ExecutionContextInterface } from '../../interface/execution-context.interface';

const resolveNameFromFunction = (fn: { readonly name?: string }): string | null =>
    isNotEmptyString(fn.name) ? fn.name : null;

const resolveNameFromConstructor = (self: { readonly constructor?: { readonly name?: string } }): string | null => {
    const ctorName = self.constructor?.name;

    return isNotEmptyString(ctorName) ? ctorName : null;
};

const getAttachedName = (self: unknown): string | null => {
    if (self === null || self === void 0 || self === globalThis) {
        return null;
    }

    if (typeof self === 'function') {
        return resolveNameFromFunction(self);
    }

    return resolveNameFromConstructor(self);
};

export const buildContext = <TArgs extends readonly unknown[]>(
    self: unknown,
    fallbackClassName: string,
    methodName: string,
    args: TArgs
): ExecutionContextInterface<TArgs> => {
    const className = getAttachedName(self) ?? fallbackClassName;

    return {
        className,
        methodName,
        args,
        logContext: `${className}::${methodName}`,
    };
};
