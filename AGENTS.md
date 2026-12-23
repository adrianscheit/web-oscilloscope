# AGENTS.md

Guidance for coding agents working in this repository.

## What this project is

A minimal browser oscilloscope + FFT spectrum analyzer built directly on the Web Audio API
(`getUserMedia` → `ChannelSplitter` → `GainNode` → `AnalyserNode`) and 2D canvas.
No framework, no runtime dependencies, no backend, no telemetry. The whole UI is one HTML page,
one small CSS file, and one bundled script.

## Stack and toolchain

- **Runtime / package manager / bundler / test runner:** Bun (1.4.x). Do not add Node/npm scripts or
  lockfiles. `package-lock.json` must not exist; `bun.lock` is committed.
- **Language:** TypeScript 7 (`typescript@^7.1.2`), configured in `tsconfig.json` with:
  `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`,
  `isolatedModules`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noEmit`.
  Because of `erasableSyntaxOnly`, **no parameter properties, enums, or namespaces** — use plain
  fields and exported const objects/unions.
- **Bundling:** `bun build src/main.ts --outfile pages/index.js --target browser --format iife --minify`.
  `pages/index.js` is generated and git-ignored; never edit it by hand.
- **Type-check:** `bun run typecheck` (runs `tsc --noEmit` through Bun).
- **Tests:** `bun test` using the auto-injected `bun:test` globals (`describe`/`test`/`expect`),
  typed via `bun-types/test-globals` in `tsconfig.json`; no `bun:test` import needed.
- **CI/CD:** `.github/workflows/pipeline.yml` uses `oven-sh/setup-bun@v2`, then
  `bun install --frozen-lockfile`, `bun test`, `bun run build`, and deploys `pages/`.
  `.github/dependabot.yml` keeps the Bun dependencies and GitHub Actions updated weekly (grouped).

## Commands

```sh
bun install
bun run dev        # watch-rebuild pages/index.js
bun run typecheck
bun test
bun run build      # typecheck + minified IIFE bundle
bunx serve pages   # local preview
```

## Repository layout

- `src/main.ts` — bootstrap only: reads form/query settings, requests audio, wires nodes/plots,
  handles pause/resume and the `requestAnimationFrame` loop.
- `src/analyzer.ts` — `ChannelAnalyzer`: per-channel `GainNode` + `AnalyserNode`, buffer sampling,
  and creation of the gain slider control.
- `src/grid.ts` — pure two-level axis tick generation (`buildAxisTicks`, `niceStep`) and label
  formatters (`formatTime`, `formatFrequency`, `formatAmplitude`, `formatDecibels`).
- `src/plot.ts` — all canvas drawing: cached background grids/axes, `PlotCanvas` (DPR-aware sizing),
  `drawWaveform`, `drawSpectrum`, peak marker/tag.
- `src/settings.ts` — pure parsing/clamping (`parseFftSize`, `parseXStabilization`,
  `maxTriggerShift`) and `Settings` type.
- `src/trigger.ts` — pure `findTriggerOffset`: nearest falling-edge zero crossing around the center.
- `tests/*.test.ts` — unit tests for pure modules (settings, trigger, grid); test globals are
  available without importing from `bun:test`.
- `pages/index.html`, `pages/styles.css` — static UI.

## Invariants and conventions

- **No runtime dependencies.** Keep the page self-contained; use platform APIs (Web Audio, Canvas 2D,
  DOM). Dev-only packages belong in `devDependencies`.
- **Strict CSP.** `pages/index.html` has a `Content-Security-Policy` meta tag with
  `default-src 'none'`, same-origin `script-src`/`style-src`, and `img-src 'self' data:`.
  - Never add inline `<script>` or `<style>`, `eval`, `new Function`, external CDNs/fonts, or
    `fetch`/XHR calls.
  - Put styles in `pages/styles.css`. Setting `element.style.*` from JS is acceptable, but prefer
    classes for anything non-dynamic.
- **Keep the UI minimal.** Small CSS, dark theme, no UI libraries or icon packs. The page is a
  fixed, non-scrolling viewport: compact control bar on top, oscilloscope fills the rest, FFT plot
  is toggled by `showFft`. Preserve the existing `id`s used by `main.ts` (`options`, `fftSize`,
  `xStabilization`, `paused`, `showFft`, `gains`, `info`, `status`, `error`, `oscilloscope`,
  `fft`).
- **Query params are untrusted input.** Apply them only to matching form controls
  (`form.elements.namedItem`), never to `innerHTML`, and always normalize values through
  `parseFftSize` / `parseXStabilization`.
- **Audio.** Disable `echoCancellation`, `noiseSuppression`, and `autoGainControl` so the waveform
  stays faithful. `AnalyserNode.fftSize` must be a power of two in `256…32768`; `smoothingTimeConstant`
  is intentionally `0` (peak-hold FFT). Channel colors cycle through a 6-color palette.
- **Trigger math.** `findTriggerOffset` returns a signed sample offset from the center
  (`+` = falling edge after center, `-` = before). Plot x for sample `i` is
  `(i - triggerOffset) * width / length`, placing the trigger at the horizontal center.
  `xStabilization` is a percentage of the view; `0` disables it and `maxTriggerShift` caps it.
- **Rendering.** Canvases are sized from CSS `getBoundingClientRect()` × `devicePixelRatio`;
  drawing uses CSS-pixel logical coordinates after `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`.
  Static grid/labels are cached in an offscreen canvas and repainted every frame via `drawImage`.
  Grids are two-level (thin minor lines, brighter major lines with labels) and the plot area is inset
  by `LEFT_AXIS_WIDTH` for the y-axis labels; traces are drawn translated by that inset.
  Recompute the cached background on `resize()` / `ResizeObserver`; if paused, redraw the frozen
  traces from the last sampled buffers.
- **Canvas 2D is intentional; do not rewrite the plots in WebGL2.** Two plots with ≤6 traces at
  screen resolution are far below the point where 2D canvas (GPU-composited, with `alpha: false`)
  is a bottleneck, and WebGL would cost text rendering, line quality, context-loss handling and a
  much larger, harder-to-test bundle for no user-visible gain. Keep per-frame allocations low,
  reuse the typed arrays created in `ChannelAnalyzer`, and keep the decimation paths (translucent
  min/max ribbon for waveforms, per-column peak for spectra when samples > 8× width) so large FFT
  sizes (`16384`, `32768`) stay cheap without hiding spikes. If profiling ever shows a real
  problem, first lower the redraw rate or cache gradients before considering a GPU pipeline.
- **Pause semantics.** Pausing suspends the `AudioContext` and stops sampling; the last frame stays
  visible. Unpausing resumes the context. Browsers may keep the context suspended until a user
  gesture — the UI shows a prompt and listens for `pointerdown`/`keydown` to resume.
- **Formatting.** 4-space indentation, single quotes, semicolons, explicit return types on exported
  functions where practical. Keep pure logic (`settings.ts`, `trigger.ts`) DOM-free and unit-tested.

## When changing code

1. Run `bun test` and `bun run build` before finishing; both must pass.
2. Add/adjust tests in `tests/*.test.ts` for changes to parsing, clamping, or trigger logic.
3. If you add an HTML element used by `main.ts`, update `byId` lookups and keep `aria-label`s.
4. Do not weaken CSP or add inline styles/scripts to make something work.
5. Keep `README.md` accurate for user-facing behavior and `AGENTS.md` accurate for conventions.

## Safety / domain notes

This is an audio-rate instrument, not a lab-grade scope. Do not promise voltage safety or precision.
Keep the hardware safety notices in `pages/index.html` and `README.md`.
