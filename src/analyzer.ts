import {
    drawSpectrum,
    drawWaveform,
    SPECTRUM_MAX_DB,
    SPECTRUM_MIN_DB,
} from './plot';
import { maxTriggerShift, type Settings } from './settings';
import { findTriggerOffset } from './trigger';

export interface ChannelInfo {
    readonly label: string;
    readonly color: string;
}

type ByteArray = Uint8Array<ArrayBuffer>;

const createGainControl = (
    channelLabel: string,
    color: string,
    gain: GainNode,
): HTMLLabelElement => {
    const label = document.createElement('label');
    label.className = 'gain';
    label.style.color = color;

    const name = document.createElement('span');
    name.textContent = channelLabel;

    const input = document.createElement('input');
    input.type = 'range';
    input.min = '1';
    input.max = '10';
    input.step = '0.1';
    input.value = '1';
    input.setAttribute('aria-label', `${channelLabel} gain`);
    input.style.accentColor = color;

    const value = document.createElement('span');
    value.className = 'gain-value';

    const update = (): void => {
        const gainValue = input.valueAsNumber;
        gain.gain.value = gainValue;
        value.textContent = gainValue.toFixed(1);
    };
    input.addEventListener('input', update);
    update();

    label.append(name, input, value);
    return label;
};

export class ChannelAnalyzer {
    readonly gain: GainNode;
    readonly analyzer: AnalyserNode;
    readonly gainControl: HTMLLabelElement;

    private readonly color: string;
    private readonly sampleRate: number;
    private fftSize: number;
    private centerIndex: number;
    private maxShift: number;
    private timeData: ByteArray;
    private fftData: ByteArray;

    constructor(audioContext: AudioContext, settings: Settings, { label, color }: ChannelInfo) {
        this.color = color;
        this.sampleRate = audioContext.sampleRate;
        this.fftSize = settings.fftSize;
        this.centerIndex = Math.floor(settings.fftSize / 2);
        this.maxShift = maxTriggerShift(settings.fftSize, settings.xStabilization);

        this.gain = audioContext.createGain();
        this.gain.channelCount = 1;

        this.analyzer = audioContext.createAnalyser();
        this.analyzer.fftSize = settings.fftSize;
        this.analyzer.smoothingTimeConstant = 0;
        // Keep the byte frequency data mapped onto the same dB span the
        // spectrum grid labels (see SPECTRUM_MIN_DB / SPECTRUM_MAX_DB in plot.ts).
        this.analyzer.minDecibels = SPECTRUM_MIN_DB;
        this.analyzer.maxDecibels = SPECTRUM_MAX_DB;

        this.timeData = new Uint8Array(settings.fftSize);
        this.fftData = new Uint8Array(this.analyzer.frequencyBinCount);

        this.gain.connect(this.analyzer);
        this.gainControl = createGainControl(label, color, this.gain);
    }

    /** Applies new settings in place, reallocating buffers only when the FFT size changes. */
    applySettings(settings: Settings): void {
        this.centerIndex = Math.floor(settings.fftSize / 2);
        this.maxShift = maxTriggerShift(settings.fftSize, settings.xStabilization);
        if (settings.fftSize === this.fftSize) return;

        this.fftSize = settings.fftSize;
        this.analyzer.fftSize = settings.fftSize;
        this.timeData = new Uint8Array(settings.fftSize);
        this.fftData = new Uint8Array(this.analyzer.frequencyBinCount);
    }

    sample(): void {
        this.analyzer.getByteTimeDomainData(this.timeData);
        this.analyzer.getByteFrequencyData(this.fftData);
    }

    drawWaveform(ctx: CanvasRenderingContext2D, width: number, plotHeight: number): void {
        const triggerOffset = findTriggerOffset(this.timeData, this.centerIndex, this.maxShift);
        drawWaveform(ctx, width, plotHeight, this.timeData, this.color, triggerOffset);
    }

    drawSpectrum(ctx: CanvasRenderingContext2D, width: number, plotHeight: number): void {
        drawSpectrum(
            ctx,
            width,
            plotHeight,
            this.fftData,
            this.color,
            this.fftSize,
            this.sampleRate,
        );
    }
}
