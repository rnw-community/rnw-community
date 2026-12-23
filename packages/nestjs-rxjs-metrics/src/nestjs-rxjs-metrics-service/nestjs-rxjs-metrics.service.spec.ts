import { describe, expect, it, vi } from 'bun:test';

import { Logger } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';

import { createMetricsRecord } from '../util/create-metrics-record.util';

import { NestJSRxJSMetricsService } from './nestjs-rxjs-metrics.service';

import type { Counter, Gauge, Histogram, Summary } from 'prom-client';

const counterMetrics = { my_counter_metric: 'My counter metric description' };
const gaugeMetrics = { my_gauge_metric: 'My gauge metric description' };
const histogramMetrics = { my_histogram_metric: 'My histogram metric description' };
const summaryMetrics = { my_summary_metric: 'My summary metric description' };

const histogramLabels = {
    my_histogram_metric: ['my_histogram_metric_label'] as const,
};

const summaryLabels = {
    my_summary_metric: ['my_summary_label'] as const,
};

const counterRecord = createMetricsRecord<Counter, typeof counterMetrics>('Counter', counterMetrics);
const gaugeRecord = createMetricsRecord<Gauge, typeof gaugeMetrics>('Gauge', gaugeMetrics);
const histogramRecord = createMetricsRecord<Histogram, typeof histogramMetrics>(
    'Histogram',
    histogramMetrics,
    histogramLabels
);
const summaryRecord = createMetricsRecord<Summary, typeof summaryMetrics>('Summary', summaryMetrics, summaryLabels);

const endTimerFn = vi.fn<(labels?: Partial<Record<string, number | string>>) => number>();

class MetricsService extends NestJSRxJSMetricsService<
    typeof counterMetrics,
    typeof gaugeMetrics,
    typeof histogramMetrics,
    typeof summaryMetrics,
    typeof histogramLabels,
    typeof summaryLabels
> {
    constructor() {
        super(counterRecord, gaugeRecord, histogramRecord, summaryRecord);
    }
}

vi.mock('@willsoto/nestjs-prometheus', () => ({
    getOrCreateMetric: () => ({ inc: vi.fn(), dec: vi.fn(), startTimer: vi.fn() }),
}));
vi.mock('@nestjs/common', () => ({ Logger: { error: vi.fn() } }));

describe('NestJSRxJSMetricsService', () => {
    it('counter metric, counter operator, with and without default increment size', async () => {
        expect.assertions(3);

        const service = new MetricsService();

        const counterSpy = vi.spyOn(counterRecord.my_counter_metric, 'inc');

        await firstValueFrom(
            of(true).pipe(service.counter('my_counter_metric')).pipe(service.counter('my_counter_metric', 2))
        );

        expect(counterSpy).toHaveBeenCalledTimes(2);
        expect(counterSpy).toHaveBeenCalledWith(1);
        expect(counterSpy).toHaveBeenCalledWith(2);
    });

    it('gauge metric, gaugeInc operator, with and without default increment size', async () => {
        expect.assertions(3);

        const service = new MetricsService();

        const gaugeSpy = vi.spyOn(gaugeRecord.my_gauge_metric, 'inc');

        await firstValueFrom(
            of(true).pipe(service.gaugeInc('my_gauge_metric')).pipe(service.gaugeInc('my_gauge_metric', 2))
        );

        expect(gaugeSpy).toHaveBeenCalledTimes(2);
        expect(gaugeSpy).toHaveBeenCalledWith(1);
        expect(gaugeSpy).toHaveBeenCalledWith(2);
    });

    it('gauge metric, gaugeDec operator, with and without default decrement size', async () => {
        expect.assertions(3);

        const service = new MetricsService();

        const gaugeSpy = vi.spyOn(gaugeRecord.my_gauge_metric, 'dec');

        await firstValueFrom(
            of(true).pipe(service.gaugeDec('my_gauge_metric')).pipe(service.gaugeDec('my_gauge_metric', 2))
        );

        expect(gaugeSpy).toHaveBeenCalledTimes(2);
        expect(gaugeSpy).toHaveBeenCalledWith(1);
        expect(gaugeSpy).toHaveBeenCalledWith(2);
    });

    it('histogram metric, histogramStart operator', async () => {
        expect.assertions(1);

        const service = new MetricsService();

        const histogramSpy = vi.spyOn(histogramRecord.my_histogram_metric, 'startTimer');

        await firstValueFrom(of(true).pipe(service.histogramStart('my_histogram_metric')));

        expect(histogramSpy).toHaveBeenCalledWith(undefined);
    });

    it('histogram metric, histogramEnd operator', async () => {
        expect.assertions(1);

        const service = new MetricsService();

        vi.spyOn(histogramRecord.my_histogram_metric, 'startTimer').mockReturnValue(endTimerFn);

        await firstValueFrom(
            of(true).pipe(service.histogramStart('my_histogram_metric'), service.histogramEnd('my_histogram_metric'))
        );

        expect(endTimerFn).toHaveBeenCalledWith(undefined);
    });

    it('histogram metric, histogramEnd operator call without start', async () => {
        expect.assertions(2);

        const service = new MetricsService();

        vi.spyOn(histogramRecord.my_histogram_metric, 'startTimer').mockReturnValue(endTimerFn);
        const loggerErrorSpy = vi.spyOn(Logger, 'error');

        await firstValueFrom(of(true).pipe(service.histogramEnd('my_histogram_metric')));

        expect(endTimerFn).not.toHaveBeenCalledWith();
        expect(loggerErrorSpy).toHaveBeenCalledWith(
            `Cannot end histogram for metric "my_histogram_metric" - It was not started`,
            'NestJSRxJSMetricsService'
        );
    });

    it('histogram metric with labels', async () => {
        expect.assertions(2);

        const service = new MetricsService();

        const histogramSpy = vi.spyOn(histogramRecord.my_histogram_metric, 'startTimer');
        vi.spyOn(histogramRecord.my_histogram_metric, 'startTimer').mockReturnValue(endTimerFn);

        await firstValueFrom(
            of(true).pipe(
                service.histogramStart('my_histogram_metric', { my_histogram_metric_label: 1 }),
                service.histogramEnd('my_histogram_metric', { my_histogram_metric_label: 2 })
            )
        );

        expect(histogramSpy).toHaveBeenCalledWith({ my_histogram_metric_label: 1 });
        expect(endTimerFn).toHaveBeenCalledWith({ my_histogram_metric_label: 2 });
    });

    it('summary metric, summaryStart operator', async () => {
        expect.assertions(1);

        const service = new MetricsService();

        const summarySpy = vi.spyOn(summaryRecord.my_summary_metric, 'startTimer');

        await firstValueFrom(of(true).pipe(service.summaryStart('my_summary_metric')));

        expect(summarySpy).toHaveBeenCalledWith(undefined);
    });

    it('summary metric, summaryEnd operator', async () => {
        expect.assertions(1);

        const service = new MetricsService();

        vi.spyOn(summaryRecord.my_summary_metric, 'startTimer').mockReturnValue(endTimerFn);

        await firstValueFrom(
            of(true).pipe(service.summaryStart('my_summary_metric'), service.summaryEnd('my_summary_metric'))
        );

        expect(endTimerFn).toHaveBeenCalledWith(undefined);
    });

    it('summary metric, summaryEnd operator call without start', async () => {
        expect.assertions(2);

        const service = new MetricsService();

        endTimerFn.mockReset();
        vi.spyOn(summaryRecord.my_summary_metric, 'startTimer').mockReturnValue(endTimerFn);
        const loggerErrorSpy = vi.spyOn(Logger, 'error');

        await firstValueFrom(of(true).pipe(service.summaryEnd('my_summary_metric')));

        expect(endTimerFn).not.toHaveBeenCalledWith(undefined);
        expect(loggerErrorSpy).toHaveBeenCalledWith(
            `Cannot end summary for metric "my_summary_metric" - It was not started`,
            'NestJSRxJSMetricsService'
        );
    });

    it('summary metric with labels', async () => {
        expect.assertions(2);

        const service = new MetricsService();

        const summarySpy = vi.spyOn(summaryRecord.my_summary_metric, 'startTimer');
        vi.spyOn(summaryRecord.my_summary_metric, 'startTimer').mockReturnValue(endTimerFn);

        await firstValueFrom(
            of(true).pipe(
                service.summaryStart('my_summary_metric', { my_summary_label: 0 }),
                service.summaryEnd('my_summary_metric', { my_summary_label: 1 })
            )
        );

        expect(summarySpy).toHaveBeenCalledWith({ my_summary_label: 0 });
        expect(endTimerFn).toHaveBeenCalledWith({ my_summary_label: 1 });
    });
});
