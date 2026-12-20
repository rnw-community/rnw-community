import type { LockModeType } from '../type/lock-mode.type';

/**
 * Decorators wait for `release()` to settle before settling the Promise or forwarding Observable completion or error, but unsubscribe starts release without waiting.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/lock-decorator/readme.md#lockhandleinterface
 */
export interface LockHandleInterface {
    /** The acquired lock key */
    readonly key: string;
    /** The mode the key was acquired in */
    readonly mode: LockModeType;
    /** Releases the key so the next waiter can acquire it */
    release: () => void | Promise<void>;
}
