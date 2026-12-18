import { of, throwError } from 'rxjs';
import { concatMap } from 'rxjs/operators';

import { RxJSFilterError } from '../../rxjs-filter-error';
import { defaultCreateError } from '../../type/create-error-fn.type';

import type { CreateErrorFn } from '../../type/create-error-fn.type';
import type { ErrorCodeOrMsgFn } from '../../type/error-code-or-msg-fn.type';
import type { OperatorFunction } from 'rxjs';

type PassingConditionFn<TInput, TOutput extends TInput> = ((val: TInput) => boolean) | ((val: TInput) => val is TOutput);

/**
 * RxJS operator passing through values that satisfy the condition and erroring the stream for the first value that does not.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/rxjs-errors/readme.md#filterwithexception
 */
export const filterWithException =
    <TInput, TOutput extends TInput = TInput>(
        passingCondition: PassingConditionFn<TInput, TOutput>,
        errorCodeOrMsgFn: ErrorCodeOrMsgFn<TInput>,
        createError: CreateErrorFn = defaultCreateError(RxJSFilterError)
    ): OperatorFunction<TInput, TOutput> =>
    source$ =>
        source$.pipe(
            concatMap(val =>
                passingCondition(val)
                    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a boolean passing condition cannot narrow TInput, so the caller guarantees the value is a TOutput
                      of(val as TOutput)
                    : throwError(() =>
                          createError(typeof errorCodeOrMsgFn === 'string' ? errorCodeOrMsgFn : errorCodeOrMsgFn(val))
                      )
            )
        );
