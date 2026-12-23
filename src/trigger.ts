/**
 * Finds the falling-edge zero crossing (sample > 128 followed by sample <= 128)
 * nearest to `center`, searching at most `maxShift` samples in either direction.
 * Returns the signed sample offset relative to `center` (0 when nothing was found).
 */
export const findTriggerOffset = (
    data: Uint8Array,
    center: number,
    maxShift: number,
): number => {
    const limit = Math.min(maxShift, data.length - 1 - center, center - 1);
    for (let offset = 1; offset <= limit; offset++) {
        const forward = center + offset;
        if (data[forward - 1]! > 128 && data[forward]! <= 128) return offset;

        const backward = center - offset;
        if (data[backward - 1]! > 128 && data[backward]! <= 128) return -offset;
    }
    return 0;
};
