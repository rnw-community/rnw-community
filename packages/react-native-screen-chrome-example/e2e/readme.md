# react-native-screen-chrome-example — e2e

The CI end-to-end tests exercise `@rnw-community/react-native-screen-chrome` through the shared demo screens. They live
in the repo root [`e2e/`](../../../e2e) project: [`e2e/tests/screen-chrome/`](../../../e2e/tests/screen-chrome) (the
functional suite) and [`e2e/tests/screen-chrome-harness/`](../../../e2e/tests/screen-chrome-harness) (the edge-fade
harness), one `<flow>.e2e.ts` per scenario, with the shared steps in
[`e2e/support/screen-chrome.ts`](../../../e2e/support/screen-chrome.ts),
[`edge-fade.ts`](../../../e2e/support/edge-fade.ts) and [`edge-fade-plan.ts`](../../../e2e/support/edge-fade-plan.ts).
Devices are leased from the simlock farm; no CI host boots a simulator or emulator.

## Running

```bash
cd e2e && npm ci
# @mobile-ci/e2e-simlock ships in mobile-ci, not on npm: install it from the tag the workflows pin, after every npm ci.
curl -fsSL https://raw.githubusercontent.com/rnw-community/mobile-ci/v4.16.0/scripts/fetch-e2e-simlock.sh | bash /dev/stdin v4.16.0 .
SIMLOCK_URL=https://simlock.vitaliiyehorov.dev SIMLOCK_TOKEN=<token> E2E_TARGET=screen-chrome-expo \
  E2E_APP_ID=<appId> E2E_APP_PATH=<built .app or .apk> npx e2e run --target ios   # or android
```

`E2E_TARGET` picks the suite: the CI target name minus its `-bare`/`-expo` suffix selects `e2e/tests/<suite>`
(`E2E_TARGET=screen-chrome-harness` runs the harness; on Android run it with `--target android-gms`, because the
`aosp_atd` image returns blank screenshots and recordings that never finalize). Build the app first
(`ios:expo`/`ios:bare`/`android:expo`/`android:bare`). A local run needs a simlock token for the farm.
`bun run e2e:harness:check` runs the metric script's unit tests without a device.

| Target      | Platform | appId                                                       |
| ----------- | -------- | ----------------------------------------------------------- |
| `apps/expo` | iOS      | `com.reactnativescreenchromeexpoexample`                    |
| `apps/expo` | Android  | `com.reactnativescreenchromeexpoexample`                    |
| `apps/bare` | iOS      | `org.reactjs.native.example.ReactNativeScreenChromeExample` |
| `apps/bare` | Android  | `com.reactnativescreenchromeexample`                        |

## Tests

The demos render their asserted edge fades through `AccessibleEdgeFade` (`src/component/accessible-edge-fade.tsx`):
`EdgeFade` opts out of accessibility, and the e2e suite reads the accessibility tree, so an accessible,
`pointerEvents="none"` view with the band's own frame (`getEdgeFadeBandMetrics`) carries the fade's testID.

- `screen-chrome/collapsible_header_snaps.e2e.ts` — a partial drag past the title cross-fade window settles on the collapsed
  endpoint via the provider-driven snap; the small title replaces the expanded one.
- `screen-chrome/collapsible_header_expands_on_scroll_back.e2e.ts` — two slow drags reach the collapsed endpoint, and scrolling
  back to the top restores the expanded title.
- `screen-chrome/static_header_stays_fixed.e2e.ts` — a full page of scrolling never moves the static header row, and the top
  fade band stays mounted above the content.
- `screen-chrome/footer_band_stays_visible.e2e.ts` — the sticky footer band, its bottom fade, and the static header all stay
  visible while the list scrolls underneath.
- `screen-chrome/snap_off_header_scrolls_freely.e2e.ts` — with `snapToCollapse: false` the header still collapses under a page
  of scrolling and expands again at the top.
- `screen-chrome/bottom_fade_follows_scroll.e2e.ts` — the scroll-driven bottom fade stays mounted while the list scrolls under
  the static header.
- `screen-chrome/tab_bar_switches_tabs.e2e.ts` — the floating tab bar's tap targets select their tab before and after scrolling.
- `screen-chrome/keyboard_footer_stays_above_keyboard.e2e.ts` — Send is tapped with the keyboard open, which only lands when the
  composer footer rides above the keyboard.
- `screen-chrome/theme_switches_scheme.e2e.ts` — the header toggle flips the provider color scheme to dark and back.
- `screen-chrome-harness/edge_fade_harness.e2e.ts` — the edge-fade regression harness: captures every scheme × background × state of
  the edge-fade screen for `harness/edge-fade-metrics.mjs`, including an independent wash-free blur-only control. iOS
  stills come from the XCTest runner, so they carry no Dynamic Island, matching the baselines.
- `screen-chrome-harness/edge_fade_temporal_harness.e2e.ts` — records six bounded programmatic ScrollView traversals, one per scheme ×
  background. It prepares the real ScrollView at offset 200 before recording, then scrolls 200→400 while a visible
  content witness moves. CI preserves every decoded MP4 frame, records the clip duration, and checks edge, luminance,
  contrast, frame-count, duration, and measured-scroll gates. On temporal top-edge background profiles, samples inside
  the measured top safe area come from the two clear side strips so a device cutout rendered in video but omitted from
  still screenshots cannot look like a fade reversal. Physical-edge color and variance still use the full width, and
  profile samples below the safe area still use the full width.

`pr.yml`'s `edge-fade-ios` and `edge-fade-android` jobs run the harness (Android on the `android-gms` target) and upload
the captures in the run's `e2e-<platform>-edge-fade--screen-chrome-harness` artifact under `edge-fade/`, with the same
`<cell>.png` and `temporal/temporal-<cell>.mp4` layout as before; `harness/edge-fade-metrics.mjs` measures them against
the baselines in `harness/baselines/`.

The demo's stripe pattern is dual-frequency: the left half is a 24-point-period grating (`P_lo`), the right half a
6-point-period grating (`P_hi`, the body-text stroke scale). The static gate measures the 20–80% contrast transition of
the 24-point half, which a true Gaussian dissolves smoothly across the band (a single 6-point stripe collapses within about
10 points of blur and so cannot tell a progressive ramp from a compressed one). The transition must span at least 20% of
the ramp below the safe area. The plateau is derived from the capture's geometry (safe-area rows over band rows), never a
constant, and a compact band's per-point step allowance scales with its shorter ramp. On full bands the 6-point half must
stay dissolved in the chrome zone (M5, worst row at most 0.2 of the reference contrast). The wash-free blur-only control also
runs the M1 double-exposure check: where the 24-point contrast is between 0.25 and 0.85, the 6-point contrast may exceed
its square by at most 0.10, whereas alpha-masked `m·blur + (1 − m)·sharp` content keeps both contrasts equal. The compact
wash-versus-blur comparison tracks the 24-point contrast against the wash from the safe-area edge.

## Readme clips and the playground matrix

Three capture suites run through the dispatch-only `docs-media.yml`, never the PR suite:

- `screen-chrome-media/demo_clips.e2e.ts` — one clip per demo on the `android-pixel` target (a Pixel 6, API 35
  `google_apis`, real animations), the shape of the GIFs in `packages/react-native-screen-chrome/docs/`.
- `screen-chrome-example-media/collapsible_header.e2e.ts` — the iOS clip for this package's own readme.
- `screen-chrome-playground/playground_matrix.e2e.ts` — every playground cell on iOS, with stills from the XCTest runner.
  Measure them from the repository root with
  `node packages/react-native-screen-chrome-example/e2e/harness/playground-metrics.mjs <the artifact's playground directory>`.

The run's `docs-media-clips` artifact holds each GIF at its path under `packages/`, ready to copy into the repository.

## What the demos document

- **Collapsible header** — compound slot grammar (`CollapsibleHeaderSlot` ×2 + `CollapsibleHeaderTitleSlot`),
  provider-owned scroll wiring through `ScreenChromeScrollView`, snap via config, a per-layer `motion` override
  (background fades in earlier than default), and an `EdgeFade position="top"` band.
- **Static header** — `ScreenChromeHeader` with safe-area padding, and the `useScreenChromeHeaderMetrics` metrics API
  driving the scroll view's `contentInsetTop` instead of re-merging the default config.
- **Header and footer** — both bands at once: static header up top, sticky footer recipe (absolute container +
  `EdgeFade position="bottom"` + safe-area padding) below, with `contentInsetBottom` reserving space so no content is
  permanently hidden behind the bar.
- **Snap off** — the collapsible header with `snapToCollapse: false`: the header follows the scroll offset and rests
  wherever the drag ends. Reduced motion has no switch of its own: with the system reduce-motion setting on, the
  provider snaps the snap-enabled collapsible demo instantly instead of animating.
- **Scroll-driven bottom fade** — `EdgeFade position="bottom"` with `scrollAnimation` ramping opacity and blur in over
  the first 160 points of scroll.
- **Floating tab bar** — a pill-shaped tab row inside `ScreenChromeFooter`; the list clears it through
  `useBottomChromeInset().chromeHeight`.
- **Keyboard-sticky footer** — the readme recipe: `ScreenChromeFooter` inside `react-native-keyboard-controller`'s
  `KeyboardStickyView` (the app root mounts `KeyboardProvider`), with a `TextInput` composer.
- **Light and dark** — `ScreenChromeProvider colorScheme` driven by app state; the fades and list repaint on toggle.

Each screen mounts its own `ScreenChromeProvider`; the navigator mounts none (one provider per scrollable).
