import { setImmediate } from 'node:timers/promises';

import { NEVER, concat, firstValueFrom, lastValueFrom, of, throwError, toArray } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { LockBusyError } from '../../error/lock-busy-error/lock-busy.error';

import { createExclusiveLockDecorator$ } from './create-exclusive-lock-decorator-observable';

import type { LockStoreInterface } from '../../interface/lock-store.interface';
import type { Observable } from 'rxjs';

const createPaymentService = () => {
    const held = new Set<string>();
    const events: string[] = [];
    const store: LockStoreInterface = {
        acquire: async (key, mode) => {
            if (held.has(key)) {
                throw new LockBusyError(key);
            }
            held.add(key);
            events.push(`${mode} ${key}`);

            return {
                key,
                mode,
                release: () => {
                    held.delete(key);
                    events.push(`release ${key}`);
                },
            };
        },
    };
    const ExclusiveLock$ = createExclusiveLockDecorator$({ store });

    class PaymentService {
        @ExclusiveLock$(([id]) => `payment:${id}`)
        capture$(id: string, updates$: Observable<string>): Observable<string> {
            events.push(`capture ${id}`);

            return updates$;
        }
    }

    return { service: new PaymentService(), events, held };
};

describe('createExclusiveLockDecorator$', () => {
    it('acquires on subscription before invoking the method and releases after all values', async () => {
        const { service, events } = createPaymentService();
        const payment$ = service.capture$('a', of('pending', 'paid'));

        expect(events).toStrictEqual([]);
        await expect(lastValueFrom(payment$.pipe(toArray()))).resolves.toStrictEqual(['pending', 'paid']);
        expect(events).toStrictEqual(['exclusive payment:a', 'capture a', 'release payment:a']);
    });

    it('rejects a second subscription on a busy key while allowing a different payment', async () => {
        const { service, events, held } = createPaymentService();
        const payment$ = service.capture$('a', NEVER);
        const subscription = payment$.subscribe();

        try {
            await expect(lastValueFrom(payment$)).rejects.toBeInstanceOf(LockBusyError);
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
        await setImmediate();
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
        expect(events).toStrictEqual(['exclusive payment:a', 'capture a', 'release payment:a']);
    });
});
