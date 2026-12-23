import { describe, expect, it, vi } from 'bun:test';

import { firstValueFrom, of } from 'rxjs';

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
        expect.assertions(2);

        const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(redis.get$(redisKey));

        expect(get).toHaveBeenCalledWith(redisKey);
        expect(data).toStrictEqual(redisValue);
    });

    it('get$ operation when redis clinet returns null', async () => {
        expect.assertions(2);

        const get = vi.fn<RedisClient['get']>().mockResolvedValue(null);
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        await expect(firstValueFrom(redis.get$(redisKey))).rejects.toThrow(
            new Error(`Error getting ${redisKey} from redis`)
        );

        expect(get).toHaveBeenCalledWith(redisKey);
    });

    it('get$ operation when redis client throws error', async () => {
        expect.assertions(2);

        const get = vi.fn<RedisClient['get']>().mockRejectedValue(null);
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        await expect(firstValueFrom(redis.get$(redisKey))).rejects.toThrow(
            new Error(`Error getting ${redisKey} from redis`)
        );

        expect(get).toHaveBeenCalledWith(redisKey);
    });

    it('set$ operation should create observable', async () => {
        expect.assertions(2);

        const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
        const redisService = getRedisService({ set });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(redis.set$(redisKey, redisValue, 1));

        expect(set).toHaveBeenCalledWith(redisKey, redisValue, 'EX', 1);
        expect(data).toBe(true);
    });

    it('set$ operation when redis client returns not OK', async () => {
        expect.assertions(2);

        const set = vi.fn<RedisClient['set']>().mockRejectedValue('FAIL');
        const redisService = getRedisService({ set });
        const redis = new NestJSRxJSRedisService(redisService);

        await expect(firstValueFrom(redis.set$(redisKey, redisValue, 1))).rejects.toThrow(
            new Error(`Error setting ${redisKey} to redis`)
        );

        expect(set).toHaveBeenCalledWith(redisKey, redisValue, 'EX', 1);
    });

    it('set$ operation when redis client throws error', async () => {
        expect.assertions(2);

        const set = vi.fn<RedisClient['set']>().mockRejectedValue('FAIL');
        const redisService = getRedisService({ set });
        const redis = new NestJSRxJSRedisService(redisService);

        await expect(firstValueFrom(redis.set$(redisKey, redisValue, 1))).rejects.toThrow(
            new Error(`Error setting ${redisKey} to redis`)
        );

        expect(set).toHaveBeenCalledWith(redisKey, redisValue, 'EX', 1);
    });

    it('del$ operation should create observable', async () => {
        expect.assertions(2);

        const del = vi.fn<RedisClient['del']>().mockResolvedValue(1);
        const redisService = getRedisService({ del });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(redis.del$(redisKey));

        expect(del).toHaveBeenCalledWith(redisKey);
        expect(data).toBe(1);
    });

    it('del$ operation when redis client throws error', async () => {
        expect.assertions(2);

        const del = vi.fn<RedisClient['del']>().mockRejectedValue(0);
        const redisService = getRedisService({ del });
        const redis = new NestJSRxJSRedisService(redisService);

        await expect(firstValueFrom(redis.del$(redisKey))).rejects.toThrow(
            new Error(`Error deleting ${redisKey} from redis`)
        );

        expect(del).toHaveBeenCalledWith(redisKey);
    });

    it('mget$ operation should create observable', async () => {
        expect.assertions(2);

        const mget = vi.fn<RedisClient['mget']>().mockResolvedValue([redisValue]);
        const redisService = getRedisService({ mget });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(redis.mget$([redisKey]));

        expect(mget).toHaveBeenCalledWith(expect.arrayContaining([redisKey]));
        expect(data).toStrictEqual({ [redisKey]: redisValue });
    });

    it('save operator', async () => {
        expect.assertions(3);

        const stringRedisValue = `"${redisValue}"`;

        const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
        const redisService = getRedisService({ set });
        const redis = new NestJSRxJSRedisService(redisService);

        const errorFn = vi.fn<(input: unknown) => string>().mockReturnValue('Error');
        const toValueFn = vi.fn<(input: unknown) => string>().mockReturnValue(stringRedisValue);

        const data = await firstValueFrom(of(redisValue).pipe(redis.save(() => redisKey, 1, errorFn, toValueFn)));

        expect(toValueFn).toHaveBeenCalledWith(redisValue);
        expect(set).toHaveBeenCalledWith(redisKey, stringRedisValue, 'EX', 1);
        expect(data).toStrictEqual(redisValue);
    });

    it('save operator default value JSON.stringify', async () => {
        expect.assertions(2);

        const stringRedisValue = `"${redisValue}"`;

        const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
        const redisService = getRedisService({ set });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(of(redisValue).pipe(redis.save(() => redisKey, 1)));

        expect(set).toHaveBeenCalledWith(redisKey, stringRedisValue, 'EX', 1);
        expect(data).toStrictEqual(redisValue);
    });

    it('load operator', async () => {
        expect.assertions(3);

        const stringRedisValue = `"${redisValue}"`;

        const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        const keyFn = (key: string): string => `${key}-modified`;
        const errorFn = vi.fn<(input: unknown) => string>().mockReturnValue('Error');
        const fromValueFn = vi.fn<(input: unknown) => string>().mockReturnValue(stringRedisValue);

        const data = await firstValueFrom(of(redisKey).pipe(redis.load(keyFn, errorFn, fromValueFn)));

        expect(get).toHaveBeenCalledWith(keyFn(redisKey));
        expect(fromValueFn).toHaveBeenCalledWith(redisValue, 0);
        expect(data).toStrictEqual(stringRedisValue);
    });

    it('load operator default value JSON.parse', async () => {
        expect.assertions(2);

        const get = vi.fn<RedisClient['get']>().mockResolvedValue(JSON.stringify(redisValue));
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(of(redisKey).pipe(redis.load()));

        expect(get).toHaveBeenCalledWith(redisKey);
        expect(data).toStrictEqual(redisValue);
    });

    it('remove operator', async () => {
        expect.assertions(2);

        const del = vi.fn<RedisClient['del']>().mockResolvedValue(1);
        const redis = new NestJSRxJSRedisService(getRedisService({ del }));

        const keyFn = (key: string): string => `${key}-modified`;
        const errorFn = vi.fn<(input: unknown) => string>().mockReturnValue('Error');

        const data = await firstValueFrom(of(redisKey).pipe(redis.remove(keyFn, errorFn)));

        expect(del).toHaveBeenCalledWith(keyFn(redisKey));
        expect(data).toStrictEqual(redisKey);
    });

    it('remove operator with default value from stream', async () => {
        expect.assertions(2);

        const del = vi.fn<RedisClient['del']>().mockResolvedValue(1);
        const redis = new NestJSRxJSRedisService(getRedisService({ del }));

        const data = await firstValueFrom(of(redisKey).pipe(redis.remove()));

        expect(del).toHaveBeenCalledWith(redisKey);
        expect(data).toStrictEqual(redisKey);
    });

    it('cache operator load existing value', async () => {
        expect.assertions(3);

        const stringRedisValue = `"${redisValue}"`;

        const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        const keyFn = (key: string): string => `${key}-modified`;
        const toValueFn = vi.fn<(value: string) => string>().mockReturnValue(stringRedisValue);

        const data = await firstValueFrom(of(redisKey).pipe(redis.cache(1, () => of(redisValue), keyFn, toValueFn)));

        expect(get).toHaveBeenCalledWith(keyFn(redisKey));
        expect(data).toStrictEqual(stringRedisValue);
        expect(toValueFn).toHaveBeenCalledWith(redisValue, 0);
    });

    it('cache operator load existing value with default handlers', async () => {
        expect.assertions(2);

        const get = vi.fn<RedisClient['get']>().mockResolvedValue(redisValue);
        const redisService = getRedisService({ get });
        const redis = new NestJSRxJSRedisService(redisService);

        const data = await firstValueFrom(of(redisKey).pipe(redis.cache(1, () => of(redisValue))));

        expect(get).toHaveBeenCalledWith(redisKey);
        expect(data).toStrictEqual(redisValue);
    });

    it('cache operator prepare and save value', async () => {
        expect.assertions(3);

        const stringRedisValue = `"${redisValue}"`;

        const set = vi.fn<RedisClient['set']>().mockResolvedValue('OK');
        const get = vi.fn<RedisClient['get']>().mockRejectedValue('');
        const redis = new NestJSRxJSRedisService(getRedisService({ get, set }));

        const keyFn = (key: string): string => `${key}-modified`;
        const fromValueFn = vi.fn<(input: string) => string>().mockReturnValue(stringRedisValue);
        const toValueFn = vi.fn<(input: unknown) => string>().mockReturnValue(stringRedisValue);

        const data = await firstValueFrom(
            of(redisKey).pipe(redis.cache(1, () => of(redisValue), keyFn, toValueFn, fromValueFn))
        );

        expect(set).toHaveBeenCalledWith(keyFn(redisKey), stringRedisValue, 'EX', 1);
        expect(data).toStrictEqual(redisValue);
        expect(fromValueFn).toHaveBeenCalledWith(redisValue);
    });

    it('increment value in redis', async () => {
        expect.assertions(2);

        const incrValue = 3;
        const incr = vi.fn<RedisClient['incr']>().mockResolvedValue(incrValue);
        const redis = new NestJSRxJSRedisService(getRedisService({ incr }));

        const data = await firstValueFrom(redis.incr$(redisKey));

        expect(incr).toHaveBeenCalledWith(redisKey);
        expect(data).toStrictEqual(incrValue);
    });

    it('incr$ operation when redis client throws error', async () => {
        expect.assertions(2);

        const incr = vi.fn<RedisClient['incr']>().mockRejectedValue(0);
        const redis = new NestJSRxJSRedisService(getRedisService({ incr }));

        await expect(firstValueFrom(redis.incr$(redisKey, `Error increment ${redisKey} from redis`))).rejects.toThrow(
            new Error(`Error increment ${redisKey} from redis`)
        );

        expect(incr).toHaveBeenCalledWith(redisKey);
    });

    it('check the remaining time to live of a key that has a timeout', async () => {
        expect.assertions(2);

        const ttl = vi.fn<RedisClient['ttl']>().mockResolvedValue(redisTTLValue);
        const redis = new NestJSRxJSRedisService(getRedisService({ ttl }));

        const data = await firstValueFrom(redis.ttl$(redisKey));

        expect(ttl).toHaveBeenCalledWith(redisKey);
        expect(data).toStrictEqual(redisTTLValue);
    });

    it('ttl$ operation when redis client throws error', async () => {
        expect.assertions(2);

        const ttl = vi.fn<RedisClient['ttl']>().mockRejectedValue(0);
        const redis = new NestJSRxJSRedisService(getRedisService({ ttl }));

        await expect(firstValueFrom(redis.ttl$(redisKey, `Error ttl ${redisKey} from redis`))).rejects.toThrow(
            new Error(`Error ttl ${redisKey} from redis`)
        );

        expect(ttl).toHaveBeenCalledWith(redisKey);
    });

    it('setting timeout for key', async () => {
        expect.assertions(2);

        const expire = vi.fn<RedisClient['expire']>().mockResolvedValue(1);
        const redis = new NestJSRxJSRedisService(getRedisService({ expire }));

        const data = await firstValueFrom(redis.expire$(redisKey, redisTTLValue));

        expect(expire).toHaveBeenCalledWith(redisKey, redisTTLValue);
        expect(data).toBe(1);
    });

    it('expire$ operation when redis client throws error', async () => {
        expect.assertions(2);

        const expire = vi.fn<RedisClient['expire']>().mockRejectedValue(0);
        const redis = new NestJSRxJSRedisService(getRedisService({ expire }));

        await expect(
            firstValueFrom(redis.expire$(redisKey, redisTTLValue, `Error setting timeout for ${redisKey} in redis`))
        ).rejects.toThrow(new Error(`Error setting timeout for ${redisKey} in redis`));

        expect(expire).toHaveBeenCalledWith(redisKey, redisTTLValue);
    });
});
