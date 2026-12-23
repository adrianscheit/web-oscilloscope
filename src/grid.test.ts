import { describe, expect, test } from 'bun:test';
import {
    buildAxisTicks,
    formatAmplitude,
    formatDecibels,
    formatFrequency,
    formatNumber,
    formatTime,
    niceStep,
} from './grid';

describe('niceStep', () => {
    test('rounds up to 1, 2 or 5 times a power of ten', () => {
        expect(niceStep(0.8)).toBe(1);
        expect(niceStep(1.2)).toBe(2);
        expect(niceStep(3)).toBe(5);
        expect(niceStep(6)).toBe(10);
        expect(niceStep(0.03)).toBeCloseTo(0.05, 12);
    });

    test('falls back to 1 for invalid input', () => {
        expect(niceStep(0)).toBe(1);
        expect(niceStep(-5)).toBe(1);
        expect(niceStep(Number.NaN)).toBe(1);
    });
});

describe('buildAxisTicks', () => {
    test('produces major ticks on nice steps and a finer minor level', () => {
        const ticks = buildAxisTicks(-1, 1, 300);
        expect(ticks.majorStep).toBe(0.5);
        expect(ticks.minorStep).toBe(0.1);
        expect(ticks.major).toEqual([-1, -0.5, 0, 0.5, 1]);
        expect(ticks.minor).toContain(-0.9);
        expect(ticks.minor).not.toContain(0);
    });

    test('keeps minor ticks strictly between major ticks', () => {
        const ticks = buildAxisTicks(0, 24000, 1200);
        expect(ticks.majorStep).toBe(1000);
        expect(ticks.minorStep).toBe(200);
        for (const value of ticks.minor) {
            expect(Math.abs(value / ticks.majorStep - Math.round(value / ticks.majorStep))).toBeGreaterThan(1e-6);
        }
    });

    test('coarsens the major step when the axis is too short to subdivide', () => {
        const ticks = buildAxisTicks(-23.2, 23.2, 400);
        expect(ticks.majorStep).toBe(10);
        expect(ticks.minorStep).toBe(2);
        expect(ticks.minor.length).toBeGreaterThan(0);
    });

    test('returns an empty set for degenerate ranges', () => {
        expect(buildAxisTicks(0, 0, 100).major).toEqual([]);
        expect(buildAxisTicks(0, 1, 0).major).toEqual([]);
    });
});

describe('axis formatters', () => {
    test('formats time with the precision of the tick step', () => {
        expect(formatTime(0, 5)).toBe('0 ms');
        expect(formatTime(-10, 5)).toBe('-10 ms');
        expect(formatTime(0.5, 0.5)).toBe('0.5 ms');
        expect(formatTime(0.25, 0.05)).toBe('0.25 ms');
    });

    test('formats amplitude with an explicit sign', () => {
        expect(formatAmplitude(0, 0.5)).toBe('0');
        expect(formatAmplitude(1, 0.5)).toBe('+1');
        expect(formatAmplitude(-0.5, 0.5)).toBe('-0.5');
    });

    test('formats decibels without a sign', () => {
        expect(formatDecibels(-100, 10)).toBe('-100');
        expect(formatDecibels(-30, 10)).toBe('-30');
    });

    test('formats plain numbers with the precision of the tick step', () => {
        expect(formatNumber(0.2, 0.2)).toBe('0.2');
        expect(formatNumber(1, 0.2)).toBe('1');
        expect(formatNumber(0.05, 0.05)).toBe('0.05');
        expect(formatNumber(-2.5, 0.5)).toBe('-2.5');
    });

    test('formats frequencies across units', () => {
        expect(formatFrequency(0)).toBe('0 Hz');
        expect(formatFrequency(500)).toBe('500 Hz');
        expect(formatFrequency(1000)).toBe('1 kHz');
        expect(formatFrequency(24000)).toBe('24 kHz');
        expect(formatFrequency(1_500_000)).toBe('1.5 MHz');
    });
});
