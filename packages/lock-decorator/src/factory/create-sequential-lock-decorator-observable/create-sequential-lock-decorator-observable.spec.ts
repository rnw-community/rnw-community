import { describe, expect, it, vi } from 'bun:test';
import { setImmediate } from 'node:timers/promises';

import { NEVER, Subject, firstValueFrom, lastValueFrom, of, retry, takeUntil, tap, throwError } from 'rxjs';

import { createSequentialLockDecorator$ } from './create-sequential-lock-decorator-observable';

import type { LockHandleInterface } from '../../interface/lock-handle.interface';
import type { LockStoreInterface } from '../../interface/lock-store.interface';
import type { Observable } from 'rxjs';

const createQueueStore = (): LockStoreInterface => {
    const tails = new Map<string, Promise<void>>();

    return {
        acquire: async (key, mode) => {
            const previous = tails.get(key);
            const released$ = new Subject<void>();
            tails.set(key, firstValueFrom(released$));
            await previous;

            return { key, mode, release: () => void released$.next() };
        },
    };
};

const createOrderService = (store: LockStoreInterface, signal?: AbortSignal) => {
    const SequentialLock$ = createSequentialLockDecorator$({ store });
    const started: string[] = [];

    class OrderService {
        @SequentialLock$({ key: ([id]) => `order:${id}`, timeoutMs: 250, signal })
        process$(_id: string, step: string, updates$: Observable<string>): Observable<string> {
            started.push(step);

            return updates$;
        }
    }

    return { service: new OrderService(), started };
};

describe('createSequentialLockDecorator$', () => {
    it('queues subscriptions by argument in FIFO order until the preceding source completes', async () => {
        const store = createQueueStore();
        const acquire = vi.spyOn(store, 'acquire');
        const { service, started } = createOrderService(store);
        const payment$ = new Subject<string>();
        const first$ = service.process$('a', 'pay', payment$);

        expect(acquire).not.toHaveBeenCalled();
        const first = lastValueFrom(first$);
        const second = lastValueFrom(service.process$('a', 'pack', of('packed')));
        const third = lastValueFrom(service.process$('a', 'ship', of('shipped')));

        await expect(lastValueFrom(service.process$('b', 'refund', of('refunded')))).resolves.toBe('refunded');
        expect(acquire).toHaveBeenCalledWith('order:a', 'sequential', expect.objectContaining({ timeoutMs: 250 }));
        payment$.next('paid');
        await setImmediate();
        expect(started).toStrictEqual(['pay', 'refund']);

        payment$.complete();
        await expect(Promise.all([first, second, third])).resolves.toStrictEqual(['paid', 'packed', 'shipped']);
        expect(started).toStrictEqual(['pay', 'refund', 'pack', 'ship']);
    });

    it('waits for release before notifying the subscriber of completion', async () => {
        expect.hasAssertions();

        const events: string[] = [];
        const release = async () => {
            await setImmediate();
            events.push('release');
        };
        const { service } = createOrderService({ acquire: async (key, mode) => ({ key, mode, release }) });
        const payment$ = service.process$('a', 'pay', of('paid'));

        await lastValueFrom(payment$.pipe(tap({ complete: () => void events.push('complete') })));
        expect(events).toStrictEqual(['release', 'complete']);
    });

    it('releases the lock when the decorated method throws synchronously', async () => {
        const failure = new Error('out of stock');
        const release = vi.fn();
        const store: LockStoreInterface = { acquire: async (key, mode) => ({ key, mode, release }) };
        const LocalLock$ = createSequentialLockDecorator$({ store });

        class OrderService {
            @LocalLock$('reserve')
            reserve$(): Observable<string> {
                throw failure;
            }
        }

        const service = new OrderService();
        await expect(lastValueFrom(service.reserve$())).rejects.toBe(failure);
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('propagates the source error and lets the next subscriber proceed', async () => {
        const { service } = createOrderService(createQueueStore());
        const failure = new Error('out of stock');
        const first = lastValueFrom(
            service.process$(
                'a',
                'reserve',
                throwError(() => failure)
            )
        );
        const second = lastValueFrom(service.process$('a', 'retry', of('reserved')));

        await expect(first).rejects.toBe(failure);
        await expect(second).resolves.toBe('reserved');
    });

    it('finishes releasing before retry requests the same key', async () => {
        const events: string[] = [];
        const release = async () => {
            await setImmediate();
            events.push('release');
        };
        const { service } = createOrderService({
            acquire: async (key, mode) => {
                events.push('acquire');

                return { key, mode, release };
            },
        });
        const failure = new Error('out of stock');
        const reserve$ = service.process$(
            'a',
            'reserve',
            throwError(() => failure)
        );

        await expect(lastValueFrom(reserve$.pipe(retry({ count: 1 })))).rejects.toBe(failure);
        expect(events).toStrictEqual(['acquire', 'release', 'acquire', 'release']);
    });

    it('releases a running subscription on unsubscribe and starts its waiter', async () => {
        const { service, started } = createOrderService(createQueueStore());
        const subscription = service.process$('a', 'watch', NEVER).subscribe();
        const next = lastValueFrom(service.process$('a', 'cancel', of('cancelled')));

        await setImmediate();
        expect(started).toStrictEqual(['watch']);
        subscription.unsubscribe();
        await expect(next).resolves.toBe('cancelled');
    });

    it('preserves the source result when release rejects', async () => {
        const release = vi.fn<() => Promise<void>>().mockRejectedValue(new Error('release failed'));
        const { service } = createOrderService({ acquire: async (key, mode) => ({ key, mode, release }) });

        await expect(lastValueFrom(service.process$('a', 'pay', of('paid')))).resolves.toBe('paid');
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('preserves the source error when release throws synchronously', async () => {
        const failure = new Error('out of stock');
        const release = vi.fn(() => {
            throw new Error('release failed');
        });
        const { service } = createOrderService({ acquire: async (key, mode) => ({ key, mode, release }) });
        const reserve$ = service.process$(
            'a',
            'reserve',
            throwError(() => failure)
        );

        await expect(lastValueFrom(reserve$)).rejects.toBe(failure);
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('preserves the source result without reporting an unhandled error when release throws synchronously', async () => {
        const release = vi.fn(() => {
            throw new Error('release failed');
        });
        const { service } = createOrderService({ acquire: async (key, mode) => ({ key, mode, release }) });
        vi.useFakeTimers();

        try {
            await expect(firstValueFrom(service.process$('a', 'pay', of('paid')))).resolves.toBe('paid');
            await vi.runAllTimersAsync();
            expect(release).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it('aborts a pending acquire on unsubscribe and releases a late handle without invoking the method', async () => {
        const release = vi.fn();
        const acquire = vi.fn<LockStoreInterface['acquire']>(async (key, mode) => ({ key, mode, release }));
        const { service, started } = createOrderService({ acquire });
        const subscription = service.process$('a', 'pay', NEVER).subscribe();
        const signal = acquire.mock.calls[0][2]?.signal;

        expect(signal?.aborted).toBe(false);
        subscription.unsubscribe();
        expect(signal?.aborted).toBe(true);
        await setImmediate();
        expect(release).toHaveBeenCalledTimes(1);
        expect(started).toStrictEqual([]);
    });

    it('reports an already aborted signal even if the store rejects with another error', async () => {
        const acquire = vi.fn<LockStoreInterface['acquire']>().mockRejectedValue(new Error('store failure'));
        const { service, started } = createOrderService({ acquire }, AbortSignal.abort());

        await expect(lastValueFrom(service.process$('a', 'pay', NEVER))).rejects.toMatchObject({ name: 'AbortError' });
        expect(started).toStrictEqual([]);
    });

    it('forwards a caller abort while the store is still waiting', async () => {
        const controller = new AbortController();
        const pending$ = new Subject<LockHandleInterface>();
        const acquire = vi.fn<LockStoreInterface['acquire']>(() => firstValueFrom(pending$));
        const { service } = createOrderService({ acquire }, controller.signal);
        const result = lastValueFrom(service.process$('a', 'pay', NEVER));

        controller.abort();
        await expect(result).rejects.toMatchObject({ name: 'AbortError' });
        expect(acquire.mock.calls[0][2]?.signal?.aborted).toBe(true);
        pending$.complete();
    });

    it('removes the caller abort listener and leaves the granted signal active after completion', async () => {
        const controller = new AbortController();
        const removeListener = vi.spyOn(controller.signal, 'removeEventListener');
        const store = createQueueStore();
        const acquire = vi.spyOn(store, 'acquire');
        const { service } = createOrderService(store, controller.signal);

        await expect(lastValueFrom(service.process$('a', 'pay', of('paid')))).resolves.toBe('paid');
        expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
        controller.abort();
        expect(acquire.mock.calls[0][2]?.signal?.aborted).toBe(false);
    });

    it('respects a subscription cancelled synchronously by the store abort listener', async () => {
        const controller = new AbortController();
        const cancelled$ = new Subject<void>();
        const release = vi.fn();
        const store: LockStoreInterface = {
            acquire: async (key, mode, options) => {
                options?.signal?.addEventListener('abort', () => void cancelled$.next());

                return { key, mode, release };
            },
        };
        const { service, started } = createOrderService(store, controller.signal);
        const result = lastValueFrom(service.process$('a', 'pay', NEVER).pipe(takeUntil(cancelled$)), {
            defaultValue: 'cancelled',
        });

        controller.abort();
        await expect(result).resolves.toBe('cancelled');
        await setImmediate();
        expect(release).toHaveBeenCalledTimes(1);
        expect(started).toStrictEqual([]);
    });
});
