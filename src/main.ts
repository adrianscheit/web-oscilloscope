import { ChannelAnalyzer } from './analyzer';
import { drawOscilloscopeGrid, drawSpectrumGrid, LEFT_AXIS_WIDTH, PlotCanvas } from './plot';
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
        if (control instanceof HTMLInputElement) {
            if (control.type === 'checkbox') {
                control.checked = value !== '0' && value.toLowerCase() !== 'false' && value.toLowerCase() !== 'off';
            } else {
                control.value = value;
            }
        } else if (control instanceof HTMLSelectElement) {
            control.value = value;
        }
    }
};

const showError = (message: string): void => {
    const banner = document.getElementById('error');
    if (!banner) return;
    banner.textContent = message;
    banner.hidden = false;
};

const describeAudioError = (error: unknown): string => {
    const name = error instanceof DOMException ? error.name : '';
    switch (name) {
        case 'NotAllowedError':
        case 'SecurityError':
            return 'Audio input permission was denied. Allow microphone/audio access and reload.';
        case 'NotFoundError':
            return 'No audio input device was found. Connect a microphone or line-in and reload.';
        case 'NotReadableError':
            return 'The audio input device is busy or unavailable. Close other applications using it and reload.';
        case 'OverconstrainedError':
            return 'The audio input device does not support the requested capture settings.';
        default:
            return `Audio input unavailable: ${describeError(error)}`;
    }
};

const formatInfo = (
    channelCount: number,
    settings: Settings,
    sampleRate: number,
    baseLatency: number,
): string => {
    const windowMs = (settings.fftSize * 1000) / sampleRate;
    const nyquistKHz = sampleRate / 2000;
    const binHz = sampleRate / settings.fftSize;
    const info = [
        `${channelCount} ch`,
        `${(sampleRate / 1000).toFixed(1)} kHz rate`,
        `${windowMs.toFixed(2)} ms window`,
        `0–${nyquistKHz.toFixed(1)} kHz span`,
        `${binHz.toFixed(2)} Hz/bin`,
    ];
    if (baseLatency > 0) info.push(`${(baseLatency * 1000).toFixed(1)} ms latency`);
    return info.join(' · ');
};

const describeError = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error);
};

const boot = async (): Promise<void> => {
    const form = byId<HTMLFormElement>('options');
    applyQueryParams(form);

    const fftSizeControl = byId<HTMLSelectElement>('fftSize');
    const stabilizationControl = byId<HTMLInputElement>('xStabilization');
    let settings: Settings = {
        fftSize: parseFftSize(fftSizeControl.value),
        xStabilization: parseXStabilization(stabilizationControl.value),
    };
    fftSizeControl.value = String(settings.fftSize);
    stabilizationControl.value = String(settings.xStabilization);

    const pausedInput = byId<HTMLInputElement>('paused');
    const showFftInput = byId<HTMLInputElement>('showFft');
    const gainsHost = byId<HTMLDivElement>('gains');
    const info = byId<HTMLParagraphElement>('info');
    const tech = byId<HTMLSpanElement>('tech');
    const status = byId<HTMLSpanElement>('status');

    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
        info.textContent = 'Audio input unavailable.';
        status.textContent = 'NO INPUT';
        showError(
            window.isSecureContext
                ? 'This browser does not support audio capture (getUserMedia is unavailable).'
                : 'Audio capture requires a secure context: open this page over HTTPS or from localhost.',
        );
        return;
    }

    const audioContext = new AudioContext({ latencyHint: 'interactive' });

    let stream: MediaStream;
    try {
        stream = await mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
            },
        });
    } catch (error) {
        info.textContent = 'Audio input unavailable.';
        status.textContent = 'NO INPUT';
        showError(describeAudioError(error));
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
    info.textContent = formatInfo(
        channelCount,
        settings,
        audioContext.sampleRate,
        audioContext.baseLatency ?? 0,
    );

    const oscilloscopePlot = new PlotCanvas(
        byId<HTMLCanvasElement>('oscilloscope'),
        (ctx, width, height) =>
            drawOscilloscopeGrid(ctx, width, height, settings.fftSize, audioContext.sampleRate),
    );
    const spectrumPlot = new PlotCanvas(
        byId<HTMLCanvasElement>('fft'),
        (ctx, width, height) => drawSpectrumGrid(ctx, width, height, audioContext.sampleRate),
    );
    spectrumPlot.canvas.hidden = !showFftInput.checked;

    let hasData = false;

    const drawTraces = (): void => {
        const showFft = showFftInput.checked;
        oscilloscopePlot.clear();
        if (showFft) spectrumPlot.clear();

        const scopeCtx = oscilloscopePlot.ctx;
        scopeCtx.save();
        scopeCtx.translate(LEFT_AXIS_WIDTH, 0);
        // Keep trigger-shifted traces and their glow inside the plot area so
        // they never paint over the y-axis labels or the axis strips.
        scopeCtx.beginPath();
        scopeCtx.rect(0, 0, oscilloscopePlot.plotWidth, oscilloscopePlot.plotHeight);
        scopeCtx.clip();
        for (const analyzer of analyzers) {
            analyzer.drawWaveform(scopeCtx, oscilloscopePlot.plotWidth, oscilloscopePlot.plotHeight);
        }
        scopeCtx.restore();

        if (showFft) {
            const fftCtx = spectrumPlot.ctx;
            fftCtx.save();
            fftCtx.translate(LEFT_AXIS_WIDTH, 0);
            fftCtx.beginPath();
            fftCtx.rect(0, 0, spectrumPlot.plotWidth, spectrumPlot.plotHeight);
            fftCtx.clip();
            for (const analyzer of analyzers) {
                analyzer.drawSpectrum(fftCtx, spectrumPlot.plotWidth, spectrumPlot.plotHeight);
            }
            fftCtx.restore();
        }
    };

    const resizePlots = (): void => {
        oscilloscopePlot.resize();
        if (showFftInput.checked) spectrumPlot.resize();
        if (hasData && (pausedInput.checked || audioContext.state !== 'running')) {
            drawTraces();
        }
    };
    const observer = new ResizeObserver(resizePlots);
    observer.observe(oscilloscopePlot.canvas);
    observer.observe(spectrumPlot.canvas);
    window.addEventListener('resize', resizePlots);

    const syncUrl = (): void => {
        const params = new URLSearchParams(window.location.search);
        params.set('fftSize', String(settings.fftSize));
        params.set('xStabilization', String(settings.xStabilization));
        params.set('paused', pausedInput.checked ? '1' : '0');
        params.set('showFft', showFftInput.checked ? '1' : '0');
        try {
            window.history.replaceState(null, '', `?${params.toString()}`);
        } catch {
            // Origins without history support (e.g. file://) simply skip URL syncing.
        }
    };

    const applySettings = (): void => {
        settings = {
            fftSize: parseFftSize(fftSizeControl.value),
            xStabilization: parseXStabilization(stabilizationControl.value),
        };
        fftSizeControl.value = String(settings.fftSize);
        stabilizationControl.value = String(settings.xStabilization);
        for (const analyzer of analyzers) analyzer.applySettings(settings);
        oscilloscopePlot.refresh();
        spectrumPlot.refresh();
        info.textContent = formatInfo(
            channelCount,
            settings,
            audioContext.sampleRate,
            audioContext.baseLatency ?? 0,
        );
        if (hasData && (pausedInput.checked || audioContext.state !== 'running')) drawTraces();
        syncUrl();
    };

    // Settings apply immediately; Enter in the form must not reload the page.
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        applySettings();
    });
    fftSizeControl.addEventListener('change', applySettings);
    stabilizationControl.addEventListener('change', applySettings);

    showFftInput.addEventListener('change', () => {
        spectrumPlot.canvas.hidden = !showFftInput.checked;
        resizePlots();
        syncUrl();
    });

    const refreshStatus = (): void => {
        if (pausedInput.checked) status.textContent = 'HOLD';
        else if (audioContext.state === 'running') status.textContent = 'RUN';
        else status.textContent = 'STANDBY — click or tap to start';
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

    pausedInput.addEventListener('change', () => {
        void syncAudioState();
        syncUrl();
    });

    oscilloscopePlot.clear();
    if (showFftInput.checked) spectrumPlot.clear();

    let frames = 0;
    let lastTechUpdate = performance.now();
    const updateTech = (now: number): void => {
        const elapsed = now - lastTechUpdate;
        if (elapsed < 500) return;
        const fps = (frames * 1000) / elapsed;
        const frameMs = frames > 0 ? elapsed / frames : 0;
        const pixelRatio = window.devicePixelRatio || 1;
        const size = `${oscilloscopePlot.width}×${oscilloscopePlot.height} px @${pixelRatio}×`;
        tech.textContent = `${fps.toFixed(0)} fps · ${frameMs.toFixed(1)} ms · ${size}`;
        frames = 0;
        lastTechUpdate = now;
    };

    const render = (): void => {
        requestAnimationFrame(render);
        const now = performance.now();
        if (!pausedInput.checked && audioContext.state === 'running') {
            for (const analyzer of analyzers) analyzer.sample();
            hasData = true;
            drawTraces();
            frames++;
        }
        updateTech(now);
    };
    requestAnimationFrame(render);

    refreshStatus();
    void syncAudioState();
};

window.addEventListener('error', (event) => {
    showError(`Unexpected error: ${event.message || 'unknown'}`);
});
window.addEventListener('unhandledrejection', (event) => {
    showError(`Unexpected error: ${describeError(event.reason)}`);
});

boot().catch((error: unknown) => {
    showError(`Oscilloscope failed to start: ${describeError(error)}`);
});
