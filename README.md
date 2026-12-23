# WEB Oscilloscope

[Live demo](https://adrianscheit.github.io/web-oscilloscope/)

A minimal, dependency-free oscilloscope and spectrum analyzer that runs entirely in the browser using the
Web Audio API. Audio is captured locally with `getUserMedia`, so nothing is uploaded and no cookies or
analytics are used.

## Features

- **Oscilloscope** (time domain) — per-channel waveform with trigger stabilization to reduce horizontal jitter.
- **Spectrum analyzer** (FFT) — frequency plot with an automatic peak-frequency marker.
- **Multi-channel** — each input channel gets its own trace and gain slider (up to 6 distinct colors).
- **Responsive high-DPI canvas** — crisp traces and labels on any screen size and pixel ratio.
- **Live tech readout** — frame rate, frame time and canvas size (`fps · ms · px @DPR`), plus sample
  rate, time window, frequency span, resolution per bin and audio base latency.
- **Zero runtime dependencies** — a single small IIFE bundle, no frameworks, no network requests.
- **Strict security posture** — CSP, referrer policy and nosniff meta tags; no inline scripts or styles.

## Quick start

Requires [Bun](https://bun.sh/) 1.4 or newer.

```sh
bun install
bun run build       # type-check, bundle src/main.ts -> pages/index.js
bunx serve pages    # or any static file server, then open http://localhost:3000
```

Grant microphone/audio-input permission when prompted. If the browser suspends audio, click or tap
anywhere on the page to start it.

### Scripts

| Script             | Description                                                              |
| ------------------ | ------------------------------------------------------------------------ |
| `bun run dev`      | Rebuild `pages/index.js` in watch mode.                                  |
| `bun run typecheck`| Run TypeScript 7 (`tsc --noEmit`) with strict settings.                  |
| `bun run bundle`   | Bundle `src/main.ts` to `pages/index.js` (browser IIFE, minified).       |
| `bun run build`    | `typecheck` followed by `bundle`.                                        |
| `bun test`         | Run the unit tests with Bun's built-in test runner.                      |

## Usage

The UI is a single non-scrolling screen: a compact control bar on top and the oscilloscope filling
all remaining space. On wide screens the control bar stays on a single line; on narrower screens
its items wrap. The FFT spectrum plot is shown below the oscilloscope and can be toggled off for a
full-height time-domain view.

### Controls

All controls live in the top bar, labeled like a scope front panel. Changes apply immediately — there
is no separate apply button, and the page does not reload:

- **ACQ** (record length / FFT size) — 256 … 32768 samples. Larger values give finer frequency
  resolution but a longer time window.
- **TRIG** (trigger window) — percentage of the view used as the trigger search window around the
  center (0–20). `0` disables stabilization. The nearest falling-edge zero crossing aligns traces.
- **HOLD** — suspends the audio context and freezes the current frame (status shows `HOLD` / `RUN`).
- **FFT** — toggles the spectrum plot on or off (the oscilloscope grows to fill the space).
- **Gain** — per-channel input gain (1×–10×) applied before analysis.

Critical problems (JavaScript disabled, missing/insecure `getUserMedia`, permission or device
errors, startup failures) are reported in a red banner at the top of the page.

### URL parameters

Settings can be pre-filled via the query string, using the same names as the form fields:

```
?fftSize=4096&xStabilization=15&showFft=0
```

The URL is kept in sync with the current settings via `history.replaceState`, so it can be copied
and shared at any time. Unknown parameters are ignored. Values are normalized: `fftSize` is snapped
to a power of two in `256…32768`, and `xStabilization` is clamped to `0…20`. Checkbox parameters
(`paused`, `showFft`) are enabled by any value except `0`, `false`, or `off`.

### Reading the plots

- Both plots use a two-level grid: thin minor lines subdivide the brighter major lines, and the major
  lines carry the axis labels. The bottom-right readout shows the current major division size
  (`ms/div · FS/div` for the oscilloscope, `Hz/div · dB/div` for the spectrum).
- The oscilloscope x-axis is labeled in milliseconds relative to the center of the buffer; the y-axis is
  full-scale amplitude (`FS`, ±1) centered on the zero line.
- The spectrum x-axis spans 0 Hz to Nyquist (half the sample rate); the y-axis spans −100 to −30 dB.
  The boxed tag marks the strongest frequency bin.

## Hardware safety

A dedicated hardware oscilloscope is far better for measurements — sound cards are optimized for audio,
not instrumentation. If you connect external signals:

- Prefer line-in over a microphone input.
- Never exceed the voltage your audio input accepts.
- Use current-limiting resistors and clipping diodes to protect the input.
- Sound card ground is usually tied to motherboard ground, so its potential cannot be set freely.

## Security

`pages/index.html` sets a strict Content-Security-Policy meta tag (`default-src 'none'` with only
same-origin script/style and `data:` images), `Referrer-Policy: no-referrer`, and
`X-Content-Type-Options: nosniff`. Styles live in `pages/styles.css` instead of inline `<style>` and the
bundle is a plain same-origin script so no `'unsafe-inline'` or `'unsafe-eval'` is needed.

Meta tags are defense-in-depth; for deployments with header control, also send the equivalent HTTP
headers (including `Permissions-Policy: microphone=(self)`).

## Project structure

```
src/
  main.ts        Bootstrap: DOM, audio capture, render loop
  analyzer.ts    Per-channel AnalyserNode + gain control
  grid.ts        Two-level axis tick generation and label formatting
  plot.ts        Canvas rendering: grids, waveform, spectrum, peak tag
  settings.ts    Pure parsing/clamping of FFT size and stabilization
  trigger.ts     Pure trigger/zero-crossing search
tests/
  *.test.ts      Bun unit tests for pure modules
pages/
  index.html     Static page with security meta tags
  styles.css     Minimal dark theme
  index.js       Generated bundle (git-ignored)
.github/workflows/pipeline.yml  Bun build + deploy to GitHub Pages
```

## Deployment

Pushing to `main` triggers the GitHub Actions workflow, which installs dependencies with Bun, runs the
tests and build, and deploys `pages/` to GitHub Pages.

## Notes

- No cookies, analytics, or stored data.
- The audio input is the only data source.
- This is not a commercial product.

## License

UNLICENSED — see repository owner. Author: Adrian Scheit.
