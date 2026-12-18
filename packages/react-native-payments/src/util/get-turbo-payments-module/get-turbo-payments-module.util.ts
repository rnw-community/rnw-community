import type { NativePaymentsType } from '../../type/native-payments.type';
import type { Maybe } from '@rnw-community/shared';

export const getTurboPaymentsModule = (): Maybe<NativePaymentsType> =>
    // oxlint-disable-next-line @typescript-eslint/no-require-imports, n/no-missing-require, @typescript-eslint/no-unsafe-member-access, typescript/no-unsafe-return -- require() is untyped, the codegen spec is the module shape
    require('../../NativePayments').default;
