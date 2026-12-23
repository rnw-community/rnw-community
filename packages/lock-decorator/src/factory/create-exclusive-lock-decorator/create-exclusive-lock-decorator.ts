import { createInterceptor } from '@rnw-community/decorators-core';

import { createLockMiddleware } from '../../util/create-lock-middleware/create-lock-middleware';

import type { CreateLockOptionsInterface } from '../../interface/create-lock-options.interface';
import type { ExclusiveLockArgumentType } from '../../type/exclusive-lock-argument.type';
import type { MethodDecoratorType } from '@rnw-community/shared';

/**
 * Creates an exclusive (skip-on-busy per key) lock decorator factory for `Promise`-returning methods.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/lock-decorator/readme.md#createexclusivelockdecorator
 */
export const createExclusiveLockDecorator =
    (options: CreateLockOptionsInterface) =>
    // oxlint-disable-next-line typescript/no-explicit-any -- decorator generic must accept any-parameter method
    <K extends (...args: readonly any[]) => Promise<unknown>, TArgs extends Parameters<K> = Parameters<K>>(
        arg: ExclusiveLockArgumentType<TArgs>
    ): MethodDecoratorType<K> =>
        // oxlint-disable-next-line slop/no-chained-type-assertions -- the AnyFn interceptor decorator cannot be related to the method-typed decorator MethodDecoratorType<K>
        createInterceptor<TArgs, unknown>({
            middleware: createLockMiddleware<TArgs>(options.store, 'exclusive', arg),
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the AnyFn interceptor decorator cannot be related to the method-typed decorator MethodDecoratorType<K>
        }) as unknown as MethodDecoratorType<K>;
