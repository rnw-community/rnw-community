import { isError, isString } from '@rnw-community/shared';

const nativeCancellationCodes: ReadonlySet<string> = new Set(['E_CANCELLED_BY_USER', 'payment_error']);

export const isNativeUserCancellation = (error: unknown): boolean =>
    isError(error) && 'code' in error && isString(error.code) && nativeCancellationCodes.has(error.code);
