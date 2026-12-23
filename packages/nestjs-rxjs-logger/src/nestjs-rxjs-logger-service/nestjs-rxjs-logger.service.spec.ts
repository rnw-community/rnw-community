import { beforeEach, describe, expect, it, vi } from 'bun:test';

import { Observable, concatMap, firstValueFrom, of, throwError } from 'rxjs';

import { getErrorMessage, isNotEmptyString } from '@rnw-community/shared';

import { AppLogLevelEnum } from '../enum/app-log-level.enum';

import { NestJSRxJSLoggerService } from './nestjs-rxjs-logger.service';

import type { LoggerService } from '@nestjs/common';

type RxJSMethod = keyof Pick<NestJSRxJSLoggerService, 'debug' | 'error' | 'info' | 'verbose' | 'warn'>;
type LoggerMethod = keyof Pick<LoggerService, 'debug' | 'error' | 'log' | 'verbose' | 'warn'>;

const loggerMock: LoggerService = {
    log: () => void 0,
    error: () => void 0,
    debug: () => void 0,
    warn: () => void 0,
    verbose: () => void 0,
};

const create$Test =
    (method: LoggerMethod, logLevel?: AppLogLevelEnum, logContext = 'logContext') =>
    async (): Promise<void> => {
        expect.assertions(2);

        const loggerMethod = vi.spyOn(loggerMock, method);

        const service = new NestJSRxJSLoggerService(loggerMock);
        const logMessage = 'logMessage';

        const stream =
            logLevel === undefined ? service.create$(logMessage) : service.create$(logMessage, logContext, logLevel);

        expect(stream).toBeInstanceOf(Observable);

        await firstValueFrom(stream);

        expect(loggerMethod).toHaveBeenCalledWith(logMessage, logContext);
    };

const print$Test =
    // oxlint-disable-next-line max-params
    (
            rxjsMethod: RxJSMethod,
            method: LoggerMethod,
            logMessage: string | ((input: unknown) => string),
            service = new NestJSRxJSLoggerService(loggerMock),
            logContext = '',
            expectAssertions = 1
        ) =>
        async (): Promise<void> => {
            if (expectAssertions > 0) {
                // oxlint-disable-next-line bun:test/no-conditional-expect -- pins the count only for the cases that expect a log call
                expect.assertions(1);
            }

            const loggerMethod = vi.spyOn(loggerMock, method);

            const getOperator = (
                messageInput: string | ((input: unknown) => string)
            ): ReturnType<NestJSRxJSLoggerService['info']> => {
                if (isNotEmptyString(logContext)) {
                    return service[rxjsMethod](messageInput, logContext);
                }

                return service[rxjsMethod](logMessage);
            };

            const value = await firstValueFrom(of(true).pipe(getOperator(logMessage)));
            const textMessage = typeof logMessage === 'function' ? logMessage(value) : logMessage;

            expect(loggerMethod).toHaveBeenCalledWith(textMessage, logContext);
        };

describe('nestJsRxJSLoggerService', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('should create observable and output log with info log level', create$Test('log', AppLogLevelEnum.info));

    it('should create observable and output log with info log debug', create$Test('debug', AppLogLevelEnum.debug));

    it('should create observable and output log with info log warn', create$Test('warn', AppLogLevelEnum.warn));

    it('should create observable and output log with info log error', create$Test('error', AppLogLevelEnum.error));

    it('should create observable and output log with info log verbose', create$Test('verbose', AppLogLevelEnum.verbose));

    it('should create observable with default context and log level', create$Test('log', undefined, ''));

    it('should print info log message', print$Test('info', 'log', 'test-info'));

    it('should print debug log message', print$Test('debug', 'debug', 'test-debug'));

    it('should print warn log message', print$Test('warn', 'warn', 'test-warn'));

    it('should print error log message', print$Test('error', 'error', 'test-error'));

    it('should print verbose log message', print$Test('verbose', 'verbose', 'test-verbose'));

    it(
        'should print info with log message function',
        print$Test('info', 'log', () => 'test-info')
    );

    it(
        'should print debug with log message function',
        print$Test('debug', 'debug', () => 'test-debug')
    );

    it(
        'should print warn with log message function',
        print$Test('warn', 'warn', () => 'test-warn')
    );

    it(
        'should print error with log message function',
        print$Test('error', 'error', () => 'test-error')
    );

    it(
        'should print verbose with log message function',
        print$Test('verbose', 'verbose', () => 'test-verbose')
    );

    it('should set log context', async () => {
        expect.assertions(5);

        const service = new NestJSRxJSLoggerService(loggerMock);
        const logMessage = 'testMessage';
        const logContext = 'customContext';

        service.setContext(logContext);

        await print$Test('info', 'log', logMessage, service, logContext, 0)();
        await print$Test('warn', 'warn', logMessage, service, logContext, 0)();
        await print$Test('error', 'error', logMessage, service, logContext, 0)();
        await print$Test('verbose', 'verbose', logMessage, service, logContext, 0)();
        await print$Test('debug', 'debug', logMessage, service, logContext, 0)();
    });

    it('should catch stream error and print error with error message function', async () => {
        expect.assertions(2);

        const loggerMethod = vi.spyOn(loggerMock, 'error');
        const service = new NestJSRxJSLoggerService(loggerMock);

        const initialMessage = 'initial error';
        const errorMessageFn = (error: unknown): string => `Modified ${getErrorMessage(error)}`;

        const stream = of(true).pipe(
            concatMap(() => throwError(() => new Error(initialMessage))),
            service.catch(errorMessageFn)
        );

        await expect(firstValueFrom(stream)).rejects.toThrow(new Error(initialMessage));

        expect(loggerMethod).toHaveBeenCalledWith(`Modified ${initialMessage}`, '');
    });

    it('should print with default context and log level', () => {
        expect.assertions(1);

        const service = new NestJSRxJSLoggerService(loggerMock);

        const loggerMethod = vi.spyOn(loggerMock, 'log');
        const testMessage = 'test';

        service.print(testMessage);

        expect(loggerMethod).toHaveBeenCalledWith(testMessage, '');
    });

    it('should skip debug and verbose output when the logger does not implement them', () => {
        expect.hasAssertions();

        const log = vi.fn();
        const warn = vi.fn();
        const service = new NestJSRxJSLoggerService({ log, error: vi.fn(), warn });

        service.print('debug message', 'ctx', AppLogLevelEnum.debug);
        service.print('verbose message', 'ctx', AppLogLevelEnum.verbose);

        expect(log).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
    });
});
