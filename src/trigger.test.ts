import { describe, expect, test } from 'bun:test';
import { findTriggerOffset } from './trigger';

const flat = (length = 64): Uint8Array => new Uint8Array(length).fill(128);

describe('findTriggerOffset', () => {
    test('returns 0 when stabilization is disabled', () => {
        const data = flat();
        data[32] = 200;
        data[33] = 100;
        expect(findTriggerOffset(data, 32, 0)).toBe(0);
    });

    test('returns 0 when there is no falling edge', () => {
        expect(findTriggerOffset(flat(), 32, 10)).toBe(0);
    });

    test('finds the nearest falling edge after the centre', () => {
        const data = flat();
        data[33] = 200;
        data[34] = 100;
        expect(findTriggerOffset(data, 32, 10)).toBe(2);
    });

    test('finds the nearest falling edge before the centre', () => {
        const data = flat();
        data[29] = 200;
        data[30] = 100;
        expect(findTriggerOffset(data, 32, 10)).toBe(-2);
    });

    test('prefers the closer of the two directions', () => {
        const data = flat();
        data[30] = 200;
        data[31] = 100; // trigger at offset -1
        data[33] = 200;
        data[34] = 100; // trigger at offset +2
        expect(findTriggerOffset(data, 32, 10)).toBe(-1);
    });

    test('does not search beyond maxShift', () => {
        const data = flat();
        data[45] = 200;
        data[46] = 100;
        expect(findTriggerOffset(data, 32, 10)).toBe(0);
        expect(findTriggerOffset(data, 32, 14)).toBe(14);
    });

    test('respects buffer bounds', () => {
        expect(() => findTriggerOffset(flat(4), 1, 10)).not.toThrow();
        expect(findTriggerOffset(flat(4), 1, 10)).toBe(0);
    });
});
