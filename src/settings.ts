export interface Settings {
    readonly fftSize: number;
    /** Width of the trigger search window as a percentage of the view (0 disables stabilization). */
    readonly xStabilization: number;
}

export const MIN_FFT_SIZE = 256;
export const MAX_FFT_SIZE = 32768;
export const DEFAULT_FFT_SIZE = 2048;
export const MAX_X_STABILIZATION = 20;
export const DEFAULT_X_STABILIZATION = 10;

/**
 * Parses an arbitrary FFT size into a valid AnalyserNode fftSize
 * (power of two in the range 256..32768).
 */
export const parseFftSize = (raw: string | null | undefined): number => {
    const value = Number.parseInt(raw ?? '', 10);
    if (!Number.isFinite(value)) return DEFAULT_FFT_SIZE;
    const clamped = Math.min(MAX_FFT_SIZE, Math.max(MIN_FFT_SIZE, value));
    return 2 ** Math.round(Math.log2(clamped));
};

export const parseXStabilization = (raw: string | null | undefined): number => {
    const value = Number.parseFloat(raw ?? '');
    if (!Number.isFinite(value)) return DEFAULT_X_STABILIZATION;
    return Math.min(MAX_X_STABILIZATION, Math.max(0, Math.round(value)));
};

/** Maximum trigger offset in samples, kept inside the buffer around the centre. */
export const maxTriggerShift = (fftSize: number, stabilizationPercent: number): number => {
    if (stabilizationPercent <= 0) return 0;
    return Math.min(
        Math.floor(fftSize / 2) - 1,
        Math.floor((fftSize * stabilizationPercent) / 100),
    );
};
