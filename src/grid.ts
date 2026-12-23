export interface AxisTicks {
    readonly majorStep: number;
    readonly minorStep: number;
    readonly major: readonly number[];
    readonly minor: readonly number[];
}

const round = (value: number): number => Number(value.toPrecision(12));

export const niceStep = (raw: number): number => {
    if (!(raw > 0) || !Number.isFinite(raw)) return 1;
    const exponent = 10 ** Math.floor(Math.log10(raw));
    const fraction = raw / exponent;
    const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    return nice * exponent;
};

const chooseMinorStep = (
    majorStep: number,
    majorSpacingPx: number,
    minMinorPx: number,
): number => {
    const exponent = 10 ** Math.floor(Math.log10(majorStep));
    const mantissa = Math.round(majorStep / exponent);
    const candidates = mantissa === 1 ? [5, 2] : mantissa === 2 ? [4, 2] : [5];
    for (const subdivisions of candidates) {
        if (majorSpacingPx / subdivisions >= minMinorPx) {
            return majorStep / subdivisions;
        }
    }
    return majorStep;
};

/**
 * Builds a two-level tick set for a linear axis. Major ticks land on nice
 * 1/2/5 steps; minor ticks subdivide each major interval as finely as the
 * available pixel length allows.
 */
export const buildAxisTicks = (
    min: number,
    max: number,
    pixelLength: number,
    targetMajorPx = 40,
    minMinorPx = 10,
): AxisTicks => {
    const range = max - min;
    if (!(range > 0) || !(pixelLength > 0)) {
        return { majorStep: 1, minorStep: 1, major: [], minor: [] };
    }

    const targetDivisions = Math.max(2, Math.round(pixelLength / targetMajorPx));
    let majorStep = niceStep(range / targetDivisions);
    let majorSpacingPx = (majorStep / range) * pixelLength;
    let minorStep = chooseMinorStep(majorStep, majorSpacingPx, minMinorPx);
    // If the major interval is too narrow to subdivide, coarsen it one nice step
    // so the grid always keeps a visible fine level.
    if (minorStep === majorStep) {
        majorStep = niceStep(majorStep * 1.5);
        majorSpacingPx = (majorStep / range) * pixelLength;
        minorStep = chooseMinorStep(majorStep, majorSpacingPx, minMinorPx);
    }

    const major: number[] = [];
    const firstMajor = Math.ceil(min / majorStep - 1e-9);
    const lastMajor = Math.floor(max / majorStep + 1e-9);
    for (let i = firstMajor; i <= lastMajor; i++) {
        major.push(round(i * majorStep));
    }

    const minor: number[] = [];
    if (minorStep < majorStep) {
        const firstMinor = Math.ceil(min / minorStep - 1e-9);
        const lastMinor = Math.floor(max / minorStep + 1e-9);
        for (let i = firstMinor; i <= lastMinor; i++) {
            const value = i * minorStep;
            const ratio = value / majorStep;
            if (Math.abs(ratio - Math.round(ratio)) > 1e-6) {
                minor.push(round(value));
            }
        }
    }

    return { majorStep, minorStep, major, minor };
};

const decimalsForStep = (step: number): number => {
    if (step >= 1) return 0;
    if (step >= 0.1) return 1;
    if (step >= 0.01) return 2;
    return 3;
};

const trimNumber = (value: number, digits: number): string =>
    value.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1');

export const formatFrequency = (hz: number): string => {
    if (hz === 0) return '0 Hz';
    if (hz >= 1_000_000) return `${trimNumber(hz / 1_000_000, 2)} MHz`;
    if (hz >= 1000) {
        const khz = hz / 1000;
        return `${trimNumber(khz, khz >= 100 ? 0 : khz >= 10 ? 1 : 2)} kHz`;
    }
    return `${trimNumber(hz, hz >= 100 ? 0 : 1)} Hz`;
};

export const formatTime = (ms: number, step: number): string => {
    const digits = decimalsForStep(step);
    const value = Math.abs(ms) < step * 1e-6 ? 0 : ms;
    return `${trimNumber(value, digits)} ms`;
};

export const formatAmplitude = (value: number, step: number): string => {
    const digits = decimalsForStep(step);
    const normalized = Math.abs(value) < step * 1e-6 ? 0 : value;
    if (normalized === 0) return '0';
    const text = trimNumber(Math.abs(normalized), digits);
    return normalized > 0 ? `+${text}` : `-${text}`;
};

export const formatDecibels = (db: number, step: number): string => {
    const digits = decimalsForStep(step);
    const normalized = Math.abs(db) < step * 1e-6 ? 0 : db;
    return trimNumber(normalized, digits);
};

export const formatNumber = (value: number, step: number): string =>
    trimNumber(value, decimalsForStep(step));
