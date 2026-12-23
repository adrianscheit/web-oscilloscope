import { describe, expect, test } from 'bun:test';
import {
    DEFAULT_FFT_SIZE,
    DEFAULT_X_STABILIZATION,
    maxTriggerShift,
    parseFftSize,
    parseXStabilization,
} from './settings';

describe('parseFftSize', () => {
    test('accepts supported powers of two', () => {
        expect(parseFftSize('256')).toBe(256);
        expect(parseFftSize('2048')).toBe(2048);
        expect(parseFftSize('32768')).toBe(32768);
    });

    test('falls back to the default when missing or invalid', () => {
        expect(parseFftSize(undefined)).toBe(DEFAULT_FFT_SIZE);
        expect(parseFftSize('')).toBe(DEFAULT_FFT_SIZE);
        expect(parseFftSize('not-a-number')).toBe(DEFAULT_FFT_SIZE);
    });

    test('clamps and snaps to the nearest power of two', () => {
        expect(parseFftSize('0')).toBe(256);
        expect(parseFftSize('999999')).toBe(32768);
        expect(parseFftSize('1000')).toBe(1024);
    });
});

describe('parseXStabilization', () => {
    test('defaults when missing or invalid', () => {
        expect(parseXStabilization(undefined)).toBe(DEFAULT_X_STABILIZATION);
        expect(parseXStabilization('abc')).toBe(DEFAULT_X_STABILIZATION);
    });

    test('clamps to the supported range and rounds', () => {
        expect(parseXStabilization('-5')).toBe(0);
        expect(parseXStabilization('99')).toBe(20);
        expect(parseXStabilization('12.6')).toBe(13);
    });
});

describe('maxTriggerShift', () => {
    test('disables the shift when stabilization is zero', () => {
        expect(maxTriggerShift(2048, 0)).toBe(0);
    });

    test('uses a percentage of the FFT window', () => {
        expect(maxTriggerShift(2048, 10)).toBe(204);
        expect(maxTriggerShift(2048, 20)).toBe(409);
    });

    test('never exceeds the buffer half', () => {
        expect(maxTriggerShift(256, 100)).toBe(127);
    });
});
