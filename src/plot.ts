import {
    buildAxisTicks,
    formatAmplitude,
    formatDecibels,
    formatFrequency,
    formatNumber,
    formatTime,
    type AxisTicks,
} from './grid';

/** Height of the label strip below the plot area, in CSS pixels. */
export const AXIS_HEIGHT = 36;
/** Width of the label strip left of the plot area, in CSS pixels. */
export const LEFT_AXIS_WIDTH = 46;
/** AnalyserNode dB range mapped onto the spectrum's vertical axis. */
export const SPECTRUM_MIN_DB = -100;
export const SPECTRUM_MAX_DB = -30;

const FONT = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const BACKGROUND = '#080d13';
const GRID_MINOR = 'rgba(148, 163, 184, 0.07)';
const GRID_MAJOR = 'rgba(148, 163, 184, 0.24)';
const GRID_ZERO = 'rgba(148, 163, 184, 0.45)';
const AXIS_LINE = 'rgba(148, 163, 184, 0.35)';
const TEXT = '#8493a5';
const TEXT_STRONG = '#cbd5e1';

const toRgba = (hex: string, alpha: number): string => {
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
    plotWidth: number,
    plotHeight: number,
): void => {
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, 0, plotHeight);
    gradient.addColorStop(0, 'rgba(56, 189, 248, 0.09)');
    gradient.addColorStop(0.5, 'rgba(56, 189, 248, 0.015)');
    gradient.addColorStop(1, 'rgba(56, 189, 248, 0.09)');
    ctx.fillStyle = gradient;
    ctx.fillRect(LEFT_AXIS_WIDTH, 0, plotWidth, plotHeight);

    ctx.fillStyle = 'rgba(2, 6, 12, 0.6)';
    ctx.fillRect(0, plotHeight, width, height - plotHeight);
    ctx.fillRect(0, 0, LEFT_AXIS_WIDTH, plotHeight);

    ctx.strokeStyle = AXIS_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, plotHeight + 0.5);
    ctx.lineTo(width, plotHeight + 0.5);
    ctx.moveTo(LEFT_AXIS_WIDTH + 0.5, 0);
    ctx.lineTo(LEFT_AXIS_WIDTH + 0.5, plotHeight);
    ctx.stroke();
};

interface GridMapping {
    readonly xToPx: (value: number) => number;
    readonly yToPx: (value: number) => number;
    readonly zeroX?: number;
    readonly zeroY?: number;
}

const drawGridLines = (
    ctx: CanvasRenderingContext2D,
    plotWidth: number,
    plotHeight: number,
    xTicks: AxisTicks,
    yTicks: AxisTicks,
    mapping: GridMapping,
): void => {
    const { xToPx, yToPx, zeroX, zeroY } = mapping;

    ctx.strokeStyle = GRID_MINOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const value of xTicks.minor) {
        const x = Math.round(xToPx(value)) + 0.5;
        if (x < 0 || x > plotWidth) continue;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, plotHeight);
    }
    for (const value of yTicks.minor) {
        const y = Math.round(yToPx(value)) + 0.5;
        if (y < 0 || y > plotHeight) continue;
        ctx.moveTo(0, y);
        ctx.lineTo(plotWidth, y);
    }
    ctx.stroke();

    ctx.strokeStyle = GRID_MAJOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const value of xTicks.major) {
        const x = Math.round(xToPx(value)) + 0.5;
        if (x < 0 || x > plotWidth) continue;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, plotHeight);
    }
    for (const value of yTicks.major) {
        const y = Math.round(yToPx(value)) + 0.5;
        if (y < 0 || y > plotHeight) continue;
        ctx.moveTo(0, y);
        ctx.lineTo(plotWidth, y);
    }
    ctx.stroke();

    ctx.strokeStyle = GRID_ZERO;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (zeroX !== undefined) {
        const x = Math.round(zeroX) + 0.5;
        if (x >= 0 && x <= plotWidth) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, plotHeight);
        }
    }
    if (zeroY !== undefined) {
        const y = Math.round(zeroY) + 0.5;
        if (y >= 0 && y <= plotHeight) {
            ctx.moveTo(0, y);
            ctx.lineTo(plotWidth, y);
        }
    }
    ctx.stroke();
};

const drawXLabels = (
    ctx: CanvasRenderingContext2D,
    plotWidth: number,
    plotHeight: number,
    height: number,
    ticks: AxisTicks,
    xToPx: (value: number) => number,
    format: (value: number) => string,
    rightInset = 0,
): void => {
    const labelY = plotHeight + (height - plotHeight) / 2;
    ctx.font = FONT;
    ctx.textBaseline = 'middle';

    ctx.strokeStyle = GRID_MAJOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const value of ticks.major) {
        const x = Math.round(xToPx(value)) + 0.5;
        if (x < 0 || x > plotWidth) continue;
        ctx.moveTo(x, plotHeight);
        ctx.lineTo(x, plotHeight + 4);
    }
    ctx.stroke();

    ctx.fillStyle = TEXT;
    let lastRight = -Infinity;
    for (const value of ticks.major) {
        const x = xToPx(value);
        if (x < 0 || x > plotWidth) continue;
        const text = format(value);
        const textWidth = ctx.measureText(text).width;
        let left = x - textWidth / 2;
        let anchor = x;
        if (left < 2) {
            left = 2;
            anchor = 2;
            ctx.textAlign = 'left';
        } else if (left + textWidth > plotWidth - 2 - rightInset) {
            left = plotWidth - 2 - rightInset - textWidth;
            anchor = plotWidth - 2 - rightInset;
            ctx.textAlign = 'right';
        } else {
            ctx.textAlign = 'center';
        }
        if (left < lastRight + 6) continue;
        ctx.fillText(text, anchor, labelY);
        lastRight = left + textWidth;
    }
};

const drawYLabels = (
    ctx: CanvasRenderingContext2D,
    plotHeight: number,
    ticks: AxisTicks,
    yToPx: (value: number) => number,
    format: (value: number) => string,
): void => {
    ctx.font = FONT;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    ctx.strokeStyle = GRID_MAJOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const value of ticks.major) {
        const y = Math.round(yToPx(value)) + 0.5;
        if (y < 0 || y > plotHeight) continue;
        ctx.moveTo(LEFT_AXIS_WIDTH - 4, y);
        ctx.lineTo(LEFT_AXIS_WIDTH, y);
    }
    ctx.stroke();

    ctx.fillStyle = TEXT;
    let lastY = Infinity;
    for (const value of ticks.major) {
        const y = yToPx(value);
        if (y < 8 || y > plotHeight - 8) continue;
        if (Math.abs(y - lastY) < 14) continue;
        ctx.fillText(format(value), LEFT_AXIS_WIDTH - 7, y);
        lastY = y;
    }
};

const drawYUnit = (ctx: CanvasRenderingContext2D, unit: string): void => {
    ctx.font = FONT;
    ctx.fillStyle = TEXT_STRONG;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unit, LEFT_AXIS_WIDTH / 2, 10);
};

const drawGridReadout = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    plotHeight: number,
    text: string,
): void => {
    ctx.font = FONT;
    ctx.fillStyle = TEXT_STRONG;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width - 8, plotHeight + (height - plotHeight) / 2);
};

export const drawOscilloscopeGrid = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    fftSize: number,
    sampleRate: number,
): void => {
    const plotWidth = Math.max(1, width - LEFT_AXIS_WIDTH);
    const plotHeight = Math.max(1, height - AXIS_HEIGHT);
    drawPanel(ctx, width, height, plotWidth, plotHeight);

    const totalMs = (fftSize * 1000) / sampleRate;
    const halfMs = totalMs / 2;
    const xTicks = buildAxisTicks(-halfMs, halfMs, plotWidth);
    const yTicks = buildAxisTicks(-1, 1, plotHeight, 30, 8);

    const xToPx = (ms: number): number => ((ms + halfMs) / totalMs) * plotWidth;
    const yToPx = (amp: number): number => ((1 - amp) / 2) * plotHeight;

    const readout = `${formatTime(xTicks.majorStep, xTicks.majorStep)}/div · ${formatNumber(yTicks.majorStep, yTicks.majorStep)} FS/div`;
    ctx.font = FONT;
    const readoutWidth = ctx.measureText(readout).width + 16;

    ctx.save();
    ctx.translate(LEFT_AXIS_WIDTH, 0);
    drawGridLines(ctx, plotWidth, plotHeight, xTicks, yTicks, {
        xToPx,
        yToPx,
        zeroX: xToPx(0),
        zeroY: yToPx(0),
    });
    drawXLabels(
        ctx,
        plotWidth,
        plotHeight,
        height,
        xTicks,
        xToPx,
        (ms) => formatTime(ms, xTicks.majorStep),
        readoutWidth,
    );
    ctx.restore();

    drawYLabels(ctx, plotHeight, yTicks, yToPx, (amp) =>
        formatAmplitude(amp, yTicks.majorStep),
    );
    drawYUnit(ctx, 'FS');
    drawGridReadout(ctx, width, height, plotHeight, readout);
};

export const drawSpectrumGrid = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sampleRate: number,
): void => {
    const plotWidth = Math.max(1, width - LEFT_AXIS_WIDTH);
    const plotHeight = Math.max(1, height - AXIS_HEIGHT);
    drawPanel(ctx, width, height, plotWidth, plotHeight);

    const nyquist = sampleRate / 2;
    const xTicks = buildAxisTicks(0, nyquist, plotWidth);
    const yTicks = buildAxisTicks(SPECTRUM_MIN_DB, SPECTRUM_MAX_DB, plotHeight, 30, 8);

    const xToPx = (hz: number): number => (hz / nyquist) * plotWidth;
    const yToPx = (db: number): number =>
        ((SPECTRUM_MAX_DB - db) / (SPECTRUM_MAX_DB - SPECTRUM_MIN_DB)) * plotHeight;

    const readout = `${formatFrequency(xTicks.majorStep)}/div · ${formatNumber(yTicks.majorStep, yTicks.majorStep)} dB/div`;
    ctx.font = FONT;
    const readoutWidth = ctx.measureText(readout).width + 16;

    ctx.save();
    ctx.translate(LEFT_AXIS_WIDTH, 0);
    drawGridLines(ctx, plotWidth, plotHeight, xTicks, yTicks, { xToPx, yToPx });
    drawXLabels(
        ctx,
        plotWidth,
        plotHeight,
        height,
        xTicks,
        xToPx,
        formatFrequency,
        readoutWidth,
    );
    ctx.restore();

    drawYLabels(ctx, plotHeight, yTicks, yToPx, (db) =>
        formatDecibels(db, yTicks.majorStep),
    );
    drawYUnit(ctx, 'dB');
    drawGridReadout(ctx, width, height, plotHeight, readout);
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

    get plotWidth(): number {
        return Math.max(1, this.cssWidth - LEFT_AXIS_WIDTH);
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

    // 8-bit PCM is centered at 128: 0 maps to the bottom, 255 to the top.
    const scaleY = plotHeight / 256;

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
            const y = (256 - data[i]!) * scaleY;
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
    const tops = new Float32Array(columns);
    const bottoms = new Float32Array(columns);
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
        tops[column] = (256 - max) * scaleY;
        bottoms[column] = (256 - min) * scaleY;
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
            const y = tops[c]!;
            if (c === runStart) ctx.moveTo(c + 0.5, y);
            else ctx.lineTo(c + 0.5, y);
        }
        for (let c = runEnd; c >= runStart; c--) {
            ctx.lineTo(c + 0.5, bottoms[c]!);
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
            xs.push(((column + 0.5) / columns) * width);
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
