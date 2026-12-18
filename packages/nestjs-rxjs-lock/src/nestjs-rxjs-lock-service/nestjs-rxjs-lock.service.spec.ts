import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { emptyFn, getErrorMessage } from '@rnw-community/shared';

import { type NestJSRxJSLockModuleOptions, defaultNestJSRxJSLockModuleOptions } from '../nestjs-rxjs-lock-module.options';

import { NestJSRxJSLockService } from './nestjs-rxjs-lock.service';

import type { Redis } from 'ioredis';

const mockRelease = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
const mockAcquire = vi.fn<() => Promise<{ release: () => Promise<boolean> }>>().mockResolvedValue({ release: mockRelease });

vi.mock('redlock', () => ({
    // oxlint-disable-next-line eslint/prefer-arrow-callback -- constructor mock invoked with new needs a function expression
    default: vi.fn(function redlockMock() {
        return { acquire: mockAcquire, release: mockRelease };
    }),
}));
enum LockCodesEnum {
    DB_CREATE_USER = 'DB_CREATE_USER',
}

class LockService extends NestJSRxJSLockService<LockCodesEnum> {
    // oxlint-disable-next-line @typescript-eslint/no-useless-constructor
    constructor(redisService: Redis, options: NestJSRxJSLockModuleOptions) {
        super(redisService, options);
    }
}

// oxlint-disable-next-line slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- the mocked redlock never touches the Redis client
const getRedisService = (): Redis => vi.fn() as unknown as Redis;

describe('nestJSRxJSLockService', () => {
    describe('lock$', () => {
        it('should acquire and release a lock with correct key', async () => {
            await new Promise<void>(resolve => {
                expect.assertions(3);

                const nestJSRxJSLockService = new LockService(getRedisService(), defaultNestJSRxJSLockModuleOptions);
                const handler$ = vi.fn(() => of(true));

                nestJSRxJSLockService.lock$('test', LockCodesEnum.DB_CREATE_USER, handler$).subscribe({
                    next: emptyFn,
                    error: emptyFn,
                    complete: () => {
                        expect(mockAcquire).toHaveBeenCalledWith(
                            [`lock:${LockCodesEnum.DB_CREATE_USER}:test`],
                            defaultNestJSRxJSLockModuleOptions.defaultExpireMs
                        );
                        expect(handler$).toHaveBeenCalledWith();
                        expect(mockRelease).toHaveBeenCalledWith();

                        resolve();
                    },
                });
            });
        });

        it('should re-throw an error thrown by the lock acquiring', async () => {
            await new Promise<void>(resolve => {
                expect.assertions(3);

                vi.clearAllMocks();

                const nestJSRxJSLockService = new LockService(getRedisService(), defaultNestJSRxJSLockModuleOptions);
                const handler$ = vi.fn(() => of(true));

                const acquireErrorText = 'Lock failed';
                mockAcquire.mockRejectedValueOnce(new Error(acquireErrorText));

                nestJSRxJSLockService.lock$('test', LockCodesEnum.DB_CREATE_USER, handler$).subscribe({
                    next: () => void resolve(),
                    error: (e: unknown) => {
                        expect(getErrorMessage(e)).toBe(acquireErrorText);
                        expect(handler$).toHaveBeenCalledTimes(0);
                        expect(mockRelease).toHaveBeenCalledTimes(0);

                        resolve();
                    },
                    complete: resolve,
                });
            });
        });

        it('should silence lock release error', async () => {
            await new Promise<void>(resolve => {
                expect.assertions(2);

                vi.clearAllMocks();

                const nestJSRxJSLockService = new LockService(getRedisService(), defaultNestJSRxJSLockModuleOptions);
                const handler$ = vi.fn(() => of(true));

                const releaseErrorText = 'Lock failed';
                mockRelease.mockRejectedValue(new Error(releaseErrorText));

                nestJSRxJSLockService.lock$('test', LockCodesEnum.DB_CREATE_USER, handler$).subscribe({
                    next: emptyFn,
                    error: emptyFn,
                    complete: () => {
                        expect(handler$).toHaveBeenCalledWith();
                        expect(mockRelease).toHaveBeenCalledWith();

                        resolve();
                    },
                });
            });
        });
    });
});
