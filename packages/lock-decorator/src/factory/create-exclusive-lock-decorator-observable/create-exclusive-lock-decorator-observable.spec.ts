import { describe, expect, it, vi } from 'bun:test';
import { setImmediate } from 'node:timers/promises';

import { NEVER, concat, firstValueFrom, lastValueFrom, of, repeat, retry, throwError, toArray } from 'rxjs';

import { LockBusyError } from '../../error/lock-busy-error/lock-busy.error';

import { createExclusiveLockDecorator$ } from './create-exclusive-lock-decorator-observable';

import type { LockStoreInterface } from '../../interface/lock-store.interface';
import type { Observable } from 'rxjs';

const createPaymentService = () => {
    const held = new Set<string>();
    const events: string[] = [];
    const capture = vi.fn((updates$: Observable<string>) => updates$);
    const release = vi.fn(async (key: string) => {
        await Promise.resolve();
        held.delete(key);
        events.push(`release ${key}`);
    });
    const store: LockStoreInterface = {
        acquire: async (key, mode) => {
            if (held.has(key)) {
                throw new LockBusyError(key);
            }
            held.add(key);
            events.push(`${mode} ${key}`);

            return { key, mode, release: () => release(key) };
        },
    };
    const ExclusiveLock$ = createExclusiveLockDecorator$({ store });

    class PaymentService {
        @ExclusiveLock$(([id]) => `payment:${id}`)
        capture$(id: string, updates$: Observable<string>): Observable<string> {
            events.push(`capture ${id}`);

            return capture(updates$);
        }
    }

    return { service: new PaymentService(), events, held, capture, release };
};

describe('createExclusiveLockDecorator$', () => {
    it('acquires on subscription before invoking the method and releases after all values', async () => {
        const { service, events } = createPaymentService();
        const payment$ = service.capture$('a', of('pending', 'paid'));

        expect(events).toStrictEqual([]);
        await expect(lastValueFrom(payment$.pipe(toArray()))).resolves.toStrictEqual(['pending', 'paid']);
        expect(events).toStrictEqual(['exclusive payment:a', 'capture a', 'release payment:a']);
    });

    it.each([
        [
            'a synchronous throw',
            () => {
                throw new Error('declined');
            },
        ],
        ['an Observable error', () => throwError(() => new Error('declined'))],
    ] as const)('releases before retrying after %s', async (_failure, fail) => {
        const { service, capture, release } = createPaymentService();
        capture.mockImplementationOnce(fail);

        await expect(lastValueFrom(service.capture$('a', of('paid')).pipe(retry({ count: 1 })))).resolves.toBe('paid');
        expect(release).toHaveBeenCalledTimes(2);
    });

    it('releases before repeating a completed subscription', async () => {
        const { service, release } = createPaymentService();
        const payments$ = service.capture$('a', of('paid')).pipe(repeat({ count: 2 }), toArray());

        await expect(lastValueFrom(payments$)).resolves.toStrictEqual(['paid', 'paid']);
        expect(release).toHaveBeenCalledTimes(2);
    });

    it('rejects a second subscription on a busy key without invoking the method again', async () => {
        const { service, events } = createPaymentService();
        const payment$ = service.capture$('a', NEVER);
        const subscription = payment$.subscribe();

        try {
            await expect(lastValueFrom(payment$)).rejects.toBeInstanceOf(LockBusyError);
            expect(events).toStrictEqual(['exclusive payment:a', 'capture a']);
        } finally {
            subscription.unsubscribe();
        }
    });

    it('allows a different payment to proceed while the first key is held', async () => {
        const { service, events, held } = createPaymentService();
        const subscription = service.capture$('a', NEVER).subscribe();

        try {
            await setImmediate();
            await expect(lastValueFrom(service.capture$('b', of('paid')))).resolves.toBe('paid');
            expect(events).toStrictEqual([
                'exclusive payment:a',
                'capture a',
                'exclusive payment:b',
                'capture b',
                'release payment:b',
            ]);
            expect(held).toStrictEqual(new Set(['payment:a']));
        } finally {
            subscription.unsubscribe();
        }
    });

    it('releases the key when a running subscription is cancelled', async () => {
        const { service, events, held } = createPaymentService();
        const subscription = service.capture$('a', NEVER).subscribe();

        await setImmediate();
        expect(events).toStrictEqual(['exclusive payment:a', 'capture a']);
        subscription.unsubscribe();
        await setImmediate();
        expect(events).toStrictEqual(['exclusive payment:a', 'capture a', 'release payment:a']);
        expect(held.size).toBe(0);
    });

    it('propagates the source error and frees the key for a retry', async () => {
        const { service } = createPaymentService();
        const failure = new Error('declined');

        await expect(
            lastValueFrom(
                service.capture$(
                    'a',
                    throwError(() => failure)
                )
            )
        ).rejects.toBe(failure);
        await expect(lastValueFrom(service.capture$('a', of('paid')))).resolves.toBe('paid');
    });

    it('releases on early unsubscribe even when the source never completes', async () => {
        const { service, events } = createPaymentService();
        const payment$ = service.capture$('a', concat(of('pending'), NEVER));

        await expect(firstValueFrom(payment$)).resolves.toBe('pending');
        await setImmediate();
        expect(events).toStrictEqual(['exclusive payment:a', 'capture a', 'release payment:a']);
    });
});
