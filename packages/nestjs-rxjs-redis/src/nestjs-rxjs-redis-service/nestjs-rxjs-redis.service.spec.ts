import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { emptyFn, getErrorMessage } from '@rnw-community/shared';

import { NestJSRxJSRedisService } from './nestjs-rxjs-redis.service';

import type { Redis } from 'ioredis';

const redisKey = 'testKey';
const redisValue = 'testValue';
const redisTTLValue = 100;

interface RedisClient {
    del: (...keys: string[]) => Promise<number>;
    expire: (key: string, seconds: number) => Promise<number>;
    get: (key: string) => Promise<string | null>;
    incr: (key: string) => Promise<number>;
    mget: (keys: string[]) => Promise<(string | null)[]>;
    set: (key: string, value: string, mode: 'EX', seconds: number) => Promise<'OK'>;
    ttl: (key: string) => Promise<number>;
}

const getRedisService = (redisClient?: Partial<RedisClient>): Redis => {
    const client: RedisClient = {
        get: vi.fn<RedisClient['get']>().mockResolvedValue(redisValue),
        set: vi.fn<RedisClient['set']>().mockResolvedValue('OK'),
        del: vi.fn<RedisClient['del']>().mockResolvedValue(1),
        mget: vi.fn<RedisClient['mget']>().mockResolvedValue([redisValue]),
        incr: vi.fn<RedisClient['incr']>().mockResolvedValue(2),
        ttl: vi.fn<RedisClient['ttl']>().mockResolvedValue(redisTTLValue),
        expire: vi.fn<RedisClient['expire']>().mockResolvedValue(1),
        ...redisClient,
    };

    // oxlint-disable-next-line slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- partial Redis double exposing only the commands under test
    return client as unknown as Redis;
};

describe('NestJSRxJSRedisService', () => {
    it('get$ operation should create observable', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.get$(redisKey).subscribe(data => {
                expect(get).toHaveBeenCalledWith(redisKey);
                expect(data).toStrictEqual(redisValue);

                resolve();
            });
        });
    });

    it('get$ operation when redis clinet returns null', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const get = vi.fn<RedisClient['get']>().mockResolvedValue(null);
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.get$(redisKey).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(get).toHaveBeenCalledWith(redisKey);
                    expect(getErrorMessage(error)).toBe(`Error getting ${redisKey} from redis`);

                    resolve();
                },
            });
        });
    });

    it('get$ operation when redis client throws error', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const get = vi.fn<RedisClient['get']>().mockRejectedValue(null);
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.get$(redisKey).subscribe({
                next: emptyFn,
                error: (error: unknown) => {
                    expect(get).toHaveBeenCalledWith(redisKey);
                    expect(getErrorMessage(error)).toBe(`Error getting ${redisKey} from redis`);

                    resolve();
                },
            });
        });
    });

    it('set$ operation should create observable', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
            const redisService = getRedisService({ set });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.set$(redisKey, redisValue, 1).subscribe(data => {
                expect(set).toHaveBeenCalledWith(redisKey, redisValue, 'EX', 1);
                expect(data).toBe(true);

                resolve();
            });
        });
    });

    it('set$ operation when redis client returns not OK', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const set = vi.fn<RedisClient['set']>().mockRejectedValue('FAIL');
            const redisService = getRedisService({ set });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.set$(redisKey, redisValue, 1).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(set).toHaveBeenCalledWith(redisKey, redisValue, 'EX', 1);
                    expect(getErrorMessage(error)).toBe(`Error setting ${redisKey} to redis`);

                    resolve();
                },
            });
        });
    });

    it('set$ operation when redis client throws error', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const set = vi.fn<RedisClient['set']>().mockRejectedValue('FAIL');
            const redisService = getRedisService({ set });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.set$(redisKey, redisValue, 1).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(set).toHaveBeenCalledWith(redisKey, redisValue, 'EX', 1);
                    expect(getErrorMessage(error)).toBe(`Error setting ${redisKey} to redis`);

                    resolve();
                },
            });
        });
    });

    it('del$ operation should create observable', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const del = vi.fn<RedisClient['del']>().mockResolvedValue(1);
            const redisService = getRedisService({ del });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.del$(redisKey).subscribe(data => {
                expect(del).toHaveBeenCalledWith(redisKey);
                expect(data).toBe(1);

                resolve();
            });
        });
    });

    it('del$ operation when redis client throws error', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const del = vi.fn<RedisClient['del']>().mockRejectedValue(0);
            const redisService = getRedisService({ del });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.del$(redisKey).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(del).toHaveBeenCalledWith(redisKey);
                    expect(getErrorMessage(error)).toBe(`Error deleting ${redisKey} from redis`);

                    resolve();
                },
            });
        });
    });

    it('mget$ operation should create observable', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const mget = vi.fn<RedisClient['mget']>().mockResolvedValue([redisValue]);
            const redisService = getRedisService({ mget });
            const redis = new NestJSRxJSRedisService(redisService);

            redis.mget$([redisKey]).subscribe(data => {
                expect(mget).toHaveBeenCalledWith(expect.arrayContaining([redisKey]));
                expect(data).toStrictEqual({ [redisKey]: redisValue });

                resolve();
            });
        });
    });

    it('save operator', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(3);

            const stringRedisValue = `"${redisValue}"`;

            const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
            const redisService = getRedisService({ set });
            const redis = new NestJSRxJSRedisService(redisService);

            const errorFn = vi.fn<(input: unknown) => string>().mockReturnValue('Error');
            const toValueFn = vi.fn<(input: unknown) => string>().mockReturnValue(stringRedisValue);

            of(redisValue)
                .pipe(redis.save(() => redisKey, 1, errorFn, toValueFn))
                .subscribe(data => {
                    expect(toValueFn).toHaveBeenCalledWith(redisValue);
                    expect(set).toHaveBeenCalledWith(redisKey, stringRedisValue, 'EX', 1);
                    expect(data).toStrictEqual(redisValue);

                    resolve();
                });
        });
    });

    it('save operator default value JSON.stringify', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const stringRedisValue = `"${redisValue}"`;

            const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
            const redisService = getRedisService({ set });
            const redis = new NestJSRxJSRedisService(redisService);

            of(redisValue)
                .pipe(redis.save(() => redisKey, 1))
                .subscribe(data => {
                    expect(set).toHaveBeenCalledWith(redisKey, stringRedisValue, 'EX', 1);
                    expect(data).toStrictEqual(redisValue);

                    resolve();
                });
        });
    });

    it('load operator', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(3);

            const stringRedisValue = `"${redisValue}"`;

            const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            const keyFn = (key: string): string => `${key}-modified`;
            const errorFn = vi.fn<(input: unknown) => string>().mockReturnValue('Error');
            const fromValueFn = vi.fn<(input: unknown) => string>().mockReturnValue(stringRedisValue);

            of(redisKey)
                .pipe(redis.load(keyFn, errorFn, fromValueFn))
                .subscribe(data => {
                    expect(get).toHaveBeenCalledWith(keyFn(redisKey));
                    expect(fromValueFn).toHaveBeenCalledWith(redisValue, 0);
                    expect(data).toStrictEqual(stringRedisValue);

                    resolve();
                });
        });
    });

    it('load operator default value JSON.parse', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const get = vi.fn<RedisClient['get']>().mockResolvedValue(JSON.stringify(redisValue));
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            of(redisKey)
                .pipe(redis.load())
                .subscribe(data => {
                    expect(get).toHaveBeenCalledWith(redisKey);
                    expect(data).toStrictEqual(redisValue);

                    resolve();
                });
        });
    });

    it('remove operator', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const del = vi.fn<RedisClient['del']>().mockResolvedValue(1);
            const redis = new NestJSRxJSRedisService(getRedisService({ del }));

            const keyFn = (key: string): string => `${key}-modified`;
            const errorFn = vi.fn<(input: unknown) => string>().mockReturnValue('Error');

            of(redisKey)
                .pipe(redis.remove(keyFn, errorFn))
                .subscribe(data => {
                    expect(del).toHaveBeenCalledWith(keyFn(redisKey));
                    expect(data).toStrictEqual(redisKey);

                    resolve();
                });
        });
    });

    it('remove operator with default value from stream', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const del = vi.fn<RedisClient['del']>().mockResolvedValue(1);
            const redis = new NestJSRxJSRedisService(getRedisService({ del }));

            of(redisKey)
                .pipe(redis.remove())
                .subscribe(data => {
                    expect(del).toHaveBeenCalledWith(redisKey);
                    expect(data).toStrictEqual(redisKey);

                    resolve();
                });
        });
    });

    it('cache operator load existing value', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(3);

            const stringRedisValue = `"${redisValue}"`;

            const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            const keyFn = (key: string): string => `${key}-modified`;
            const toValueFn = vi.fn().mockReturnValue(stringRedisValue);

            of(redisKey)
                .pipe(redis.cache(1, () => of(redisValue), keyFn, toValueFn))
                .subscribe(data => {
                    expect(get).toHaveBeenCalledWith(keyFn(redisKey));
                    expect(data).toStrictEqual(stringRedisValue);
                    expect(toValueFn).toHaveBeenCalledWith(redisValue, 0);

                    resolve();
                });
        });
    });

    it('cache operator load existing value with default handlers', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
            const redisService = getRedisService({ get });
            const redis = new NestJSRxJSRedisService(redisService);

            of(redisKey)
                .pipe(redis.cache(1, () => of(redisValue)))
                .subscribe(data => {
                    expect(get).toHaveBeenCalledWith(redisKey);
                    expect(data).toStrictEqual(redisValue);

                    resolve();
                });
        });
    });

    it('cache operator prepare and save value', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(3);

            const stringRedisValue = `"${redisValue}"`;

            const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
            const get = vi.fn<RedisClient['get']>().mockRejectedValue('');
            const redis = new NestJSRxJSRedisService(getRedisService({ get, set }));

            const keyFn = (key: string): string => `${key}-modified`;
            const fromValueFn = vi.fn<(input: string) => string>().mockReturnValue(stringRedisValue);
            const toValueFn = vi.fn<(input: unknown) => string>().mockReturnValue(stringRedisValue);

            of(redisKey)
                .pipe(redis.cache(1, () => of(redisValue), keyFn, toValueFn, fromValueFn))
                .subscribe(data => {
                    expect(set).toHaveBeenCalledWith(keyFn(redisKey), stringRedisValue, 'EX', 1);
                    expect(data).toStrictEqual(redisValue);
                    expect(fromValueFn).toHaveBeenCalledWith(redisValue);

                    resolve();
                });
        });
    });

    it('increment value in redis', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const incrValue = 3;
            const incr = vi.fn<RedisClient['incr']>().mockResolvedValue(incrValue);
            const redis = new NestJSRxJSRedisService(getRedisService({ incr }));

            redis.incr$(redisKey).subscribe(data => {
                expect(incr).toHaveBeenCalledWith(redisKey);
                expect(data).toStrictEqual(incrValue);

                resolve();
            });
        });
    });

    it('incr$ operation when redis client throws error', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const incr = vi.fn<RedisClient['incr']>().mockRejectedValue(0);
            const redis = new NestJSRxJSRedisService(getRedisService({ incr }));

            redis.incr$(redisKey, `Error increment ${redisKey} from redis`).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(incr).toHaveBeenCalledWith(redisKey);
                    expect(getErrorMessage(error)).toBe(`Error increment ${redisKey} from redis`);

                    resolve();
                },
            });
        });
    });

    it('check the remaining time to live of a key that has a timeout', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const ttl = vi.fn<RedisClient['ttl']>().mockResolvedValue(redisTTLValue);
            const redis = new NestJSRxJSRedisService(getRedisService({ ttl }));

            redis.ttl$(redisKey).subscribe(data => {
                expect(ttl).toHaveBeenCalledWith(redisKey);
                expect(data).toStrictEqual(redisTTLValue);

                resolve();
            });
        });
    });

    it('ttl$ operation when redis client throws error', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const ttl = vi.fn<RedisClient['ttl']>().mockRejectedValue(0);
            const redis = new NestJSRxJSRedisService(getRedisService({ ttl }));

            redis.ttl$(redisKey, `Error ttl ${redisKey} from redis`).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(ttl).toHaveBeenCalledWith(redisKey);
                    expect(getErrorMessage(error)).toBe(`Error ttl ${redisKey} from redis`);

                    resolve();
                },
            });
        });
    });

    it('setting timeout for key', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const expire = vi.fn<RedisClient['expire']>().mockResolvedValue(1);
            const redis = new NestJSRxJSRedisService(getRedisService({ expire }));

            redis.expire$(redisKey, redisTTLValue).subscribe(data => {
                expect(expire).toHaveBeenCalledWith(redisKey, redisTTLValue);
                expect(data).toBe(1);

                resolve();
            });
        });
    });

    it('expire$ operation when redis client throws error', async () => {
        await new Promise<void>(resolve => {
            expect.assertions(2);

            const expire = vi.fn<RedisClient['expire']>().mockRejectedValue(0);
            const redis = new NestJSRxJSRedisService(getRedisService({ expire }));

            redis.expire$(redisKey, redisTTLValue, `Error setting timeout for ${redisKey} in redis`).subscribe({
                next: emptyFn,
                error(error: unknown) {
                    expect(expire).toHaveBeenCalledWith(redisKey, redisTTLValue);
                    expect(getErrorMessage(error)).toBe(`Error setting timeout for ${redisKey} in redis`);

                    resolve();
                },
            });
        });
    });
});
