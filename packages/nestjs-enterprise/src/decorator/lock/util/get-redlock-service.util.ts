import { validateRedlock } from './validate-redlock.util';

import type { LockHandle } from '../interface/lock-handle.interface';
import type { LockServiceInterface } from '../interface/lock-service.interface';
import type { LockableService } from '../lockable.service';

export const getRedlockService = (instance: unknown): LockServiceInterface => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the instance is validated as a LockableService by validateRedlock
    const self = instance as LockableService;
    validateRedlock(self);

    return {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- redlock Lock is structurally the LockHandle consumed by the lock service
        acquire: (keys, dur) => self.redlock.acquire(keys, dur) as unknown as Promise<LockHandle>,
        tryAcquire: (keys, dur) =>
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the swallowed acquire failure resolves to undefined, matching LockHandle | undefined
            self.redlock
                .acquire(keys, dur, { retryCount: 0 })
                // oxlint-disable-next-line no-undefined
                .catch(() => undefined) as Promise<LockHandle | undefined>,
    };
};
