/** Height of the label strip below the plot area, in CSS pixels. */
export const AXIS_HEIGHT = 36;

const FONT = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const BACKGROUND = '#080d13';
const GRID = 'rgba(148, 163, 184, 0.14)';
const GRID_STRONG = 'rgba(148, 163, 184, 0.32)';
const TEXT = '#8493a5';
const TEXT_STRONG = '#cbd5e1';

const niceStep = (raw: number): number => {
    const exponent = 10 ** Math.floor(Math.log10(raw));
    const fraction = raw / exponent;
    const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    return nice * exponent;
};

const trimNumber = (value: number, digits: number): string =>
    value.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1');

const toRgba = (hex: string, alpha: number): string => {
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const formatFrequency = (hz: number): string => {
    if (hz >= 1_000_000) return `${trimNumber(hz / 1_000_000, 2)} MHz`;
    if (hz >= 1000) {
        const khz = hz / 1000;
        return `${trimNumber(khz, khz >= 100 ? 0 : khz >= 10 ? 1 : 2)} kHz`;
    }
    return `${trimNumber(hz, hz >= 100 ? 0 : 1)} Hz`;
};

const get2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
    // The background always fills the whole canvas, so an opaque context is safe
    // and lets the browser skip alpha blending on every frame.
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas is not supported by this browser.');
    return ctx;
};

const drawPanel = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    plotHeight: number,
): void => {
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, 0, plotHeight);
    gradient.addColorStop(0, 'rgba(56, 189, 248, 0.09)');
    gradient.addColorStop(0.5, 'rgba(56, 189, 248, 0.015)');
    gradient.addColorStop(1, 'rgba(56, 189, 248, 0.09)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, plotHeight);

    ctx.fillStyle = 'rgba(2, 6, 12, 0.6)';
    ctx.fillRect(0, plotHeight, width, height - plotHeight);

    // Classic 10 x 8 oscilloscope graticule with a brighter center crosshair.
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
        const y = Math.round((plotHeight * i) / 8) + 0.5;
        ctx.strokeStyle = i === 4 ? GRID_STRONG : GRID;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }
    for (let i = 1; i < 10; i++) {
        const x = Math.round((width * i) / 10) + 0.5;
        ctx.strokeStyle = i === 5 ? GRID_STRONG : GRID;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, plotHeight);
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, plotHeight + 0.5);
    ctx.lineTo(width, plotHeight + 0.5);
    ctx.stroke();
};

interface GridLine {
    readonly x: number;
    readonly label: string;
    readonly strong?: boolean;
}

const drawVerticalGrid = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    plotHeight: number,
    lines: readonly GridLine[],
): void => {
    const labelY = plotHeight + (height - plotHeight) / 2;
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const line of lines) {
        const x = Math.round(line.x) + 0.5;
        ctx.strokeStyle = line.strong ? GRID_STRONG : GRID;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, plotHeight);
        ctx.stroke();

        const textX = Math.min(Math.max(line.x, 24), width - 24);
        ctx.fillStyle = line.strong ? TEXT_STRONG : TEXT;
        ctx.fillText(line.label, textX, labelY);
    }
};

export const drawOscilloscopeGrid = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    fftSize: number,
    sampleRate: number,
): void => {
    const plotHeight = height - AXIS_HEIGHT;
    drawPanel(ctx, width, height, plotHeight);

    const totalMs = (fftSize * 1000) / sampleRate;
    const halfMs = totalMs / 2;
    const step = niceStep(halfMs / 4);
    const count = Math.floor(halfMs / step);
    const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
    const lines: GridLine[] = [];

    for (let i = -count; i <= count; i++) {
        const ms = i * step;
        lines.push({
            x: width * (0.5 + ms / totalMs),
            label: `${trimNumber(ms, digits)} ms`,
            strong: i === 0,
        });
    }

    drawVerticalGrid(ctx, width, height, plotHeight, lines);
};

export const drawSpectrumGrid = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sampleRate: number,
): void => {
    const plotHeight = height - AXIS_HEIGHT;
    drawPanel(ctx, width, height, plotHeight);

    const nyquist = sampleRate / 2;
    const step = niceStep(nyquist / 5);
    const lines: GridLine[] = [];

    for (let hz = 0; hz <= nyquist + step * 0.001; hz += step) {
        lines.push({
            x: (hz / nyquist) * width,
            label: formatFrequency(hz),
            strong: hz === 0,
        });
    }

    drawVerticalGrid(ctx, width, height, plotHeight, lines);
};

/**
 * Owns a responsive, DPR-aware canvas with a cached static background (grid + labels).
 * Call `resize()` when the CSS size or device pixel ratio changes, then `clear()`
 * and draw the traces for the current frame.
 */
export class PlotCanvas {
    readonly canvas: HTMLCanvasElement;
    readonly ctx: CanvasRenderingContext2D;

    private readonly drawBackground: (
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
    ) => void;
    private background: HTMLCanvasElement | null = null;
    private cssWidth = 0;
    private cssHeight = 0;
    private pixelRatio = 1;

    constructor(
        canvas: HTMLCanvasElement,
        drawBackground: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
    ) {
        this.canvas = canvas;
        this.ctx = get2d(canvas);
        this.drawBackground = drawBackground;
        this.resize();
    }

    get width(): number {
        return this.cssWidth;
    }

    get height(): number {
        return this.cssHeight;
    }

    get plotHeight(): number {
        return Math.max(1, this.cssHeight - AXIS_HEIGHT);
    }

    resize(): void {
        const rect = this.canvas.getBoundingClientRect();
        const width = Math.max(1, Math.round(rect.width));
        const height = Math.max(1, Math.round(rect.height));
        const pixelRatio = window.devicePixelRatio || 1;
        if (
            this.background &&
            width === this.cssWidth &&
            height === this.cssHeight &&
            pixelRatio === this.pixelRatio
        ) {
            return;
        }

        this.cssWidth = width;
        this.cssHeight = height;
        this.pixelRatio = pixelRatio;
        this.canvas.width = Math.round(width * pixelRatio);
        this.canvas.height = Math.round(height * pixelRatio);
        this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        const background = document.createElement('canvas');
        background.width = this.canvas.width;
        background.height = this.canvas.height;
        const backgroundCtx = get2d(background);
        backgroundCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        this.drawBackground(backgroundCtx, width, height);
        this.background = background;

        this.clear();
    }

    /** Rebuilds the cached background (grid and labels) after a settings change. */
    refresh(): void {
        this.background = null;
        this.resize();
    }

    clear(): void {
        if (!this.background) return;
        this.ctx.drawImage(this.background, 0, 0, this.cssWidth, this.cssHeight);
    }
}


export const drawWaveform = (
    ctx: CanvasRenderingContext2D,
    width: number,
    plotHeight: number,
    data: Uint8Array,
    color: string,
    triggerOffset: number,
): void => {
    const length = data.length;
    if (length < 2) return;

    const scaleY = plotHeight / 255;

    if (length / width <= 8) {
        const scaleX = width / length;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        for (let i = 0; i < length; i++) {
            const x = (i - triggerOffset) * scaleX;
            const y = data[i]! * scaleY;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
        return;
    }

    // More samples than pixels: draw a translucent min/max ribbon per pixel
    // column. This keeps large FFT sizes cheap without hiding narrow spikes,
    // and stays readable instead of turning into a solid block.
    const columns = Math.max(1, Math.floor(width));
    const mins = new Float32Array(columns).fill(plotHeight);
    const maxs = new Float32Array(columns);
    const valid = new Uint8Array(columns);

    for (let column = 0; column < columns; column++) {
        const rawStart = Math.floor((column * length) / columns) + triggerOffset;
        const rawEnd = Math.floor(((column + 1) * length) / columns) + triggerOffset;
        const start = Math.max(0, rawStart);
        const end = Math.min(length, rawEnd <= rawStart ? rawStart + 1 : rawEnd);
        if (start >= end) continue;

        let min = 255;
        let max = 0;
        for (let i = start; i < end; i++) {
            const value = data[i]!;
            if (value < min) min = value;
            if (value > max) max = value;
        }
        mins[column] = min * scaleY;
        maxs[column] = max * scaleY;
        valid[column] = 1;
    }

    ctx.save();
    ctx.beginPath();
    let column = 0;
    while (column < columns) {
        while (column < columns && !valid[column]) column++;
        if (column >= columns) break;
        const runStart = column;
        while (column + 1 < columns && valid[column + 1]) column++;
        const runEnd = column;

        for (let c = runStart; c <= runEnd; c++) {
            const y = maxs[c]!;
            if (c === runStart) ctx.moveTo(c + 0.5, y);
            else ctx.lineTo(c + 0.5, y);
        }
        for (let c = runEnd; c >= runStart; c--) {
            ctx.lineTo(c + 0.5, mins[c]!);
        }
        ctx.closePath();
        column = runEnd + 1;
    }

    const ribbon = ctx.createLinearGradient(0, 0, 0, plotHeight);
    ribbon.addColorStop(0, toRgba(color, 0.16));
    ribbon.addColorStop(0.5, toRgba(color, 0.32));
    ribbon.addColorStop(1, toRgba(color, 0.16));
    ctx.fillStyle = ribbon;
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
};

const drawTag = (
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    width: number,
): void => {
    ctx.save();
    ctx.font = FONT;
    const paddingX = 6;
    const boxHeight = 18;
    const boxWidth = ctx.measureText(text).width + paddingX * 2;
    const boxX = Math.min(Math.max(x - boxWidth / 2, 4), Math.max(4, width - boxWidth - 4));
    const boxY = Math.max(4, y - boxHeight - 9);

    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 4);
    else ctx.rect(boxX, boxY, boxWidth, boxHeight);
    ctx.fillStyle = 'rgba(8, 13, 20, 0.9)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, boxX + paddingX, boxY + boxHeight / 2 + 0.5);
    ctx.restore();
};

export const drawSpectrum = (
    ctx: CanvasRenderingContext2D,
    width: number,
    plotHeight: number,
    fftData: Uint8Array,
    color: string,
    fftSize: number,
    sampleRate: number,
): void => {
    const length = fftData.length;
    if (length < 2) return;

    const scaleX = width / length;
    const amplitudeScale = plotHeight / 255;

    let maxIndex = 0;
    let maxValue = fftData[0]!;
    for (let i = 1; i < length; i++) {
        const value = fftData[i]!;
        if (value > maxValue) {
            maxValue = value;
            maxIndex = i;
        }
    }

    const xs: number[] = [];
    const ys: number[] = [];
    if (length / width <= 8) {
        for (let i = 0; i < length; i++) {
            xs.push(i * scaleX);
            ys.push(plotHeight - fftData[i]! * amplitudeScale);
        }
    } else {
        // More bins than pixels: keep the peak value of each pixel column so
        // narrow tones are not lost while the path stays short.
        const columns = Math.max(1, Math.floor(width));
        for (let column = 0; column < columns; column++) {
            const start = Math.floor((column * length) / columns);
            const end = Math.max(start + 1, Math.floor(((column + 1) * length) / columns));
            let peak = 0;
            for (let i = start; i < end && i < length; i++) {
                const value = fftData[i]!;
                if (value > peak) peak = value;
            }
            xs.push((column + 0.5) / columns * width);
            ys.push(plotHeight - peak * amplitudeScale);
        }
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, plotHeight);
    for (let i = 0; i < xs.length; i++) ctx.lineTo(xs[i]!, ys[i]!);
    ctx.lineTo(xs[xs.length - 1] ?? 0, plotHeight);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, 0, 0, plotHeight);
    fill.addColorStop(0, toRgba(color, 0.38));
    fill.addColorStop(1, toRgba(color, 0.02));
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < xs.length; i++) {
        if (i === 0) ctx.moveTo(xs[i]!, ys[i]!);
        else ctx.lineTo(xs[i]!, ys[i]!);
    }
    ctx.stroke();
    ctx.restore();

    if (maxValue > 2) {
        let peakBin = maxIndex;
        if (maxIndex > 0 && maxIndex < length - 1) {
            const left = fftData[maxIndex - 1]!;
            const right = fftData[maxIndex + 1]!;
            const denominator = left - 2 * maxValue + right;
            if (denominator !== 0) {
                const delta = Math.min(0.5, Math.max(-0.5, (0.5 * (left - right)) / denominator));
                peakBin = maxIndex + delta;
            }
        }
        const hz = (peakBin * sampleRate) / fftSize;
        const x = peakBin * scaleX;
        const y = plotHeight - maxValue * amplitudeScale;

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.stroke();
        ctx.restore();

        drawTag(ctx, formatFrequency(hz), x, y, color, width);
    }
};
