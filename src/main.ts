import { ChannelAnalyzer } from './analyzer';
import { drawOscilloscopeGrid, drawSpectrumGrid, PlotCanvas } from './plot';
import { parseFftSize, parseXStabilization, type Settings } from './settings';

const CHANNEL_COLORS = [
    '#ff5470',
    '#34d399',
    '#60a5fa',
    '#fbbf24',
    '#22d3ee',
    '#c084fc',
] as const;

const byId = <T extends HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing element #${id}`);
    return element as T;
};

const applyQueryParams = (form: HTMLFormElement): void => {
    const params = new URLSearchParams(window.location.search);
    for (const [name, value] of params) {
        const control = form.elements.namedItem(name);
        if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
            control.value = value;
        }
    }
};

const formatInfo = (channelCount: number, settings: Settings, sampleRate: number): string => {
    const windowMs = (settings.fftSize * 1000) / sampleRate;
    const nyquistKHz = sampleRate / 2000;
    const binHz = sampleRate / settings.fftSize;
    return [
        `${channelCount} ch`,
        `${(sampleRate / 1000).toFixed(1)} kHz rate`,
        `${windowMs.toFixed(2)} ms window`,
        `0–${nyquistKHz.toFixed(1)} kHz span`,
        `${binHz.toFixed(2)} Hz/bin`,
    ].join(' · ');
};

const describeError = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error);
};

const boot = async (): Promise<void> => {
    const form = byId<HTMLFormElement>('options');
    applyQueryParams(form);

    const fftSizeControl = byId<HTMLSelectElement>('fftSize');
    const stabilizationControl = byId<HTMLInputElement>('xStabilization');
    const settings: Settings = {
        fftSize: parseFftSize(fftSizeControl.value),
        xStabilization: parseXStabilization(stabilizationControl.value),
    };
    fftSizeControl.value = String(settings.fftSize);
    stabilizationControl.value = String(settings.xStabilization);

    const pausedInput = byId<HTMLInputElement>('paused');
    const gainsHost = byId<HTMLDivElement>('gains');
    const info = byId<HTMLParagraphElement>('info');
    const status = byId<HTMLSpanElement>('status');

    const audioContext = new AudioContext({ latencyHint: 'interactive' });

    let stream: MediaStream;
    try {
        stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
            },
        });
    } catch (error) {
        info.textContent = 'Audio input unavailable.';
        status.textContent = `No audio input: ${describeError(error)}`;
        await audioContext.close();
        return;
    }

    const source = audioContext.createMediaStreamSource(stream);
    const channelCount = Math.max(1, Math.min(32, source.channelCount || 1));
    const splitter = audioContext.createChannelSplitter(channelCount);
    const analyzers: ChannelAnalyzer[] = [];

    for (let channel = 0; channel < channelCount; channel++) {
        const analyzer = new ChannelAnalyzer(audioContext, settings, {
            label: `CH${channel + 1}`,
            color: CHANNEL_COLORS[channel % CHANNEL_COLORS.length]!,
        });
        splitter.connect(analyzer.gain, channel);
        gainsHost.append(analyzer.gainControl);
        analyzers.push(analyzer);
    }
    source.connect(splitter);
    info.textContent = formatInfo(channelCount, settings, audioContext.sampleRate);

    const oscilloscopePlot = new PlotCanvas(
        byId<HTMLCanvasElement>('oscilloscope'),
        (ctx, width, height) =>
            drawOscilloscopeGrid(ctx, width, height, settings.fftSize, audioContext.sampleRate),
    );
    const spectrumPlot = new PlotCanvas(
        byId<HTMLCanvasElement>('fft'),
        (ctx, width, height) => drawSpectrumGrid(ctx, width, height, audioContext.sampleRate),
    );

    let hasData = false;

    const drawTraces = (): void => {
        oscilloscopePlot.clear();
        spectrumPlot.clear();
        for (const analyzer of analyzers) {
            analyzer.drawWaveform(
                oscilloscopePlot.ctx,
                oscilloscopePlot.width,
                oscilloscopePlot.plotHeight,
            );
            analyzer.drawSpectrum(
                spectrumPlot.ctx,
                spectrumPlot.width,
                spectrumPlot.plotHeight,
            );
        }
    };

    const resizePlots = (): void => {
        oscilloscopePlot.resize();
        spectrumPlot.resize();
        if (hasData && (pausedInput.checked || audioContext.state !== 'running')) {
            drawTraces();
        }
    };
    const observer = new ResizeObserver(resizePlots);
    observer.observe(oscilloscopePlot.canvas);
    observer.observe(spectrumPlot.canvas);
    window.addEventListener('resize', resizePlots);

    const refreshStatus = (): void => {
        if (pausedInput.checked) status.textContent = 'Paused';
        else if (audioContext.state === 'running') status.textContent = 'Live';
        else status.textContent = 'Click or tap anywhere to start audio';
    };
    audioContext.addEventListener('statechange', refreshStatus);

    const syncAudioState = async (): Promise<void> => {
        const shouldRun = !pausedInput.checked;
        if (shouldRun && audioContext.state !== 'running') {
            try {
                await audioContext.resume();
            } catch (error) {
                status.textContent = `Could not resume audio: ${describeError(error)}`;
            }
        } else if (!shouldRun && audioContext.state === 'running') {
            try {
                await audioContext.suspend();
            } catch (error) {
                status.textContent = `Could not pause audio: ${describeError(error)}`;
            }
        }
        refreshStatus();
    };

    const unlockAudio = (): void => {
        if (!pausedInput.checked && audioContext.state !== 'running') void syncAudioState();
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);

    pausedInput.addEventListener('change', () => void syncAudioState());

    oscilloscopePlot.clear();
    spectrumPlot.clear();

    const render = (): void => {
        requestAnimationFrame(render);
        if (pausedInput.checked || audioContext.state !== 'running') return;

        for (const analyzer of analyzers) analyzer.sample();
        hasData = true;
        drawTraces();
    };
    requestAnimationFrame(render);

    refreshStatus();
    void syncAudioState();
};

void boot();
