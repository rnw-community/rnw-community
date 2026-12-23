import { createInterceptor } from '@rnw-community/decorators-core';

import { createLockMiddleware } from '../../util/create-lock-middleware/create-lock-middleware';

import type { CreateLockOptionsInterface } from '../../interface/create-lock-options.interface';
import type { SequentialLockArgumentType } from '../../type/sequential-lock-argument.type';
import type { MethodDecoratorType } from '@rnw-community/shared';

/**
 * Creates a sequential (FIFO-queued per key) lock decorator factory for `Promise`-returning methods.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/lock-decorator/readme.md#createsequentiallockdecorator
 */
export const createSequentialLockDecorator =
    (options: CreateLockOptionsInterface) =>
    // oxlint-disable-next-line typescript/no-explicit-any -- decorator generic must accept any-parameter method
    <K extends (...args: readonly any[]) => Promise<unknown>, TArgs extends Parameters<K> = Parameters<K>>(
        arg: SequentialLockArgumentType<TArgs>
    ): MethodDecoratorType<K> =>
        // oxlint-disable-next-line slop/no-chained-type-assertions -- the AnyFn interceptor decorator cannot be related to the method-typed decorator MethodDecoratorType<K>
        createInterceptor<TArgs, unknown>({
            middleware: createLockMiddleware<TArgs>(options.store, 'sequential', arg),
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the AnyFn interceptor decorator cannot be related to the method-typed decorator MethodDecoratorType<K>
        }) as unknown as MethodDecoratorType<K>;
