# @rnw-community/react-native-collapsible-header

Generic slot-based collapsible header animation for React Native Reanimated with provider-based scroll wiring,
snap-to-endpoint, overlay mode, overscroll stretch, and React Compiler precompiled output.

## Package Commands

```bash
bun run test && bun run test:coverage && bun run build && bun run ts && bun run ts:nodenext
# lint and formatting run from the repository root: bun run lint:fix && bun run format
```

## Architecture

```text
src/
  assert/
    assert-collapsible-header-progress.assert.ts — normalized progress validation
    assert-finite-collapsible-header-motion-value.assert.ts — finite translation validation
    assert-valid-collapsible-header-geometry.assert.ts — header geometry validation
    assert-valid-collapsible-header-motion-config.assert.ts — normalized motion validation
  collapsible-header/
    collapsible-header.tsx       — public component, layer composition, scroll-source resolution
    collapsible-header.spec.tsx  — rendering, a11y, mode, defaults, and validation coverage
    collapsible-header-roll-transition.spec.tsx — fade/roll collapsed transition layer tree and roll motion
    collapsible-header-motion.spec.tsx — animation, clamping, and interaction coverage
    collapsible-header-accessibility.spec.tsx — pointer-event and accessibility handoff across the cross-fade
    collapsible-header-web-accessibility.spec.tsx — aria-hidden handoff with the `.web` accessibility variant
    collapsible-header-hit-testing.spec.tsx — header shell pointer-event defaulting and caller override
  component/
    collapsible-header-collapsed-layer.tsx — internal collapsed layer; wraps it in the clip band under 'roll'
  config/
    default-collapsible-header-motion.config.ts — public original-compatible motion preset
    resolve-collapsible-header-motion.config.ts — partial motion override resolution
  context/
    collapsible-header-progress.context.ts — internal progress context provided by the header
    collapsible-header-scroll.context.ts — internal scroll wiring context provided by the provider
  hooks/
    use-collapsible-header-animated-layers/
      use-collapsible-header-animated-layers.hook.ts — internal progress-space animated style/props orchestration
      use-collapsible-header-animated-layers.spec.ts
    use-collapsible-header-snap-registration/
      use-collapsible-header-snap-registration.hook.ts — internal snap geometry registration effect
      use-collapsible-header-snap-registration.spec.tsx — shared-slot ownership across mount and unmount order
    use-collapsible-header-progress/
      use-collapsible-header-progress.hook.ts — public slot-facing collapse progress hook
      use-collapsible-header-progress.spec.tsx
    use-collapsible-header-scroll/
      use-collapsible-header-scroll.hook.ts — public scrollable-facing wiring hook
      use-collapsible-header-scroll.spec.tsx
  interface/
    collapsible-header-animation-config.interface.ts — internal animation hook input
    collapsible-header-motion-config.interface.ts — public normalized motion contract
    collapsible-header-props.interface.ts — public slot, geometry, behavior, style, and ViewProps contract
    collapsible-header-scroll.interface.ts — public scroll wiring contract returned by the scroll hook
    collapsible-header-scroll-context-value.interface.ts — internal context value (adds snap registry)
    collapsible-header-scroll-worklets-config.interface.ts — internal scroll worklet factory input
    collapsible-header-snap-config.interface.ts — internal snap geometry shape
  provider/
    collapsible-header-provider/
      collapsible-header-provider.tsx — public provider owning scrollY, scroll handler, ref, snap registry
      collapsible-header-provider.spec.tsx
      collapsible-header-provider-reduced-motion.spec.tsx — animated/instant snap per system motion setting
      collapsible-header-provider-scrollables.spec.tsx — snap wiring across every supported scrollable shape
  type/
    collapsible-header-collapsed-transition.type.ts — public 'fade' | 'roll' collapsed-content entry style
    collapsible-header-mode.type.ts — public 'flow' | 'overlay' layout strategy
    collapsible-header-scroll-ref.type.ts — public animated scroll ref attachable to any scrollable
  util/
    create-collapsible-header-scroll-worklets/
      create-collapsible-header-scroll-worklets.ts — internal scroll/drag worklet factory; snap runs once the
                                                     released scroll holds still for three frames (a rAF watch on the
                                                     UI runtime), never from momentum events — Android only emits
                                                     those when a plain JS momentum prop sets `sendMomentumEvents`,
                                                     which a worklet-only `onScroll` handler never does
      create-collapsible-header-scroll-worklets.spec.ts
    get-collapsible-header-layer-accessibility-props/
      get-collapsible-header-layer-accessibility-props.ts — internal worklet: native per-layer a11y hiding pair
      get-collapsible-header-layer-accessibility-props.web.ts — internal worklet: web `aria-hidden` variant
      get-collapsible-header-layer-accessibility-props.spec.ts
      get-collapsible-header-layer-accessibility-props.web.spec.ts
    get-collapsible-header-content-inset-style/
      get-collapsible-header-content-inset-style.ts — public overlay-mode content inset helper
      get-collapsible-header-content-inset-style.spec.ts
    get-collapsible-header-snap-offset/
      get-collapsible-header-snap-offset.ts — pure worklet computing the nearest snap endpoint
      get-collapsible-header-snap-offset.spec.ts
  index.ts                       — public exports
```

## Invariants

- The consumer owns both content slots, safe-area handling, typography, colors, and product behavior. Scroll is owned
  either by the consumer (`scrollY` prop) or by `CollapsibleHeaderProvider`; the prop wins when both exist.
- The package owns header height, background opacity, expanded opacity/translation/scale, collapsed opacity/translation,
  clamping, persistent layer placement, visible-layer pointer events, and visible-layer accessibility focus (the hidden
  transition layer is removed from the accessibility tree).
- Every layer is transparent to touches it does not own, the height-animated shell included: background `none`,
  persistent and visible transition layer `box-none`, shell `box-none`. An `auto` shell hit-tests across the whole
  header rectangle and eats taps meant for the scrollable beneath it — a non-interactive title would then stop
  dismissing the keyboard through `keyboardShouldPersistTaps`. The shell default lives in `styles.header`, ahead of
  `headerStyle` in the style array, so a caller-supplied `pointerEvents` wins; the library's animated shell style is
  merged last but only ever sets `height`. The style channel is deliberate — a `pointerEvents` prop is resolved ahead
  of the style value, so a prop default could not be overridden by `headerStyle` at all.
- All layer animations are expressed in normalized progress space via one `useDerivedValue`; the same progress shared
  value is provided to slot content through `useCollapsibleHeaderProgress`.
- **One provider per scrollable, mounted inside each screen — never once around a navigator.** A provider owns exactly
  one `scrollY`, scroll handler, scroll ref, and snap slot, so that is its unit of identity. Per-screen providers keep
  sibling screens independent (pinned by `collapsible-header-provider-isolation.spec.tsx` and by the example's two
  e2e freeze tests); a provider shared across screens makes the last-scrolled screen drive every header. Several
  headers within one screen may share a provider — they animate from one offset by design.
- `snap` requires the provider **and** a mounted `CollapsibleHeader` — the provider owns the slot, the header fills it,
  so a provider whose snapping header is unmounted (tab switch, `freezeOnBlur`) simply stops snapping until it returns.
  Snapping drives the registered scrollable via `scrollTo`; headers register snap geometry
  into the provider's shared-value registry on mount and clear it once the last snapping header unmounts — the provider
  counts slot owners in a plain ref, so unmounting one header never disables a still-mounted one whatever the mount
  order, and the count never depends on the context value being re-created to re-run every header's effect. Snapping is a
  property of the scrollable, not the header: `assertVacantCollapsibleHeaderSnapSlot` throws when a second snapping
  header claims the slot with different geometry, and `assertSnappableCollapsibleHeaderScroll` throws when `snap` is
  combined with a caller-owned `scrollY` prop (the two sources could disagree). A keyed registry with a min/max union
  policy is the escape hatch if multi-header snapping ever becomes a real requirement — deliberately not built.
- Snapping is animated only while the system allows motion: the provider reads `useReducedMotion()` and passes
  `snapAnimated` into the worklet factory, which forwards it as `scrollTo`'s `animated` argument. Not configurable —
  an animated snap is motion the user never initiated, so it follows the platform setting rather than a prop.
- `CollapsibleHeaderScrollRef` (the type of the provider's `scrollRef`) is `AnimatedRef<Component>` intersected with a
  `(instance: never) => void` call signature. `useAnimatedRef<Component>()` satisfies it with no cast (return-type-void
  assignability), and the extra signature makes it assignable to `React.Ref<T>` for every `T` through `RefCallback`'s
  bivariant parameter — instance refs (`Animated.FlatList`), `createAnimatedComponent` wrappers, and imperative handle
  refs (FlashList, LegendList) alike. A generic type parameter was rejected: Reanimated 3.17, the peer floor at the time, constrains
  `AnimatedRef<T extends Component>`, which handle-shaped refs cannot satisfy. Plain `AnimatedRef<Component>` was
  rejected too: under `@types/react` 19 its call signature returns `ShadowNodeWrapper | HTMLElement`, which no
  `RefCallback` accepts. FlashList and LegendList stay out of `package.json` — the contract is structural, so support is
  type-level plus readme recipes, and specs use locally declared handle-shaped stubs.
- `collapseDistance` defaults to `expandedHeight - collapsedHeight`; `collapseStart` is optional, non-negative, and
  defaults to `0`.
- `collapsedTransition` is a header prop, not a `CollapsibleHeaderMotionConfig` field: adding a required field to that
  exported normalized interface would break callers that build a full config object. `'fade'` (default) renders the
  exact pre-existing layer tree. `'roll'` cannot be expressed by `motion` alone — a view's `overflow: 'hidden'` never
  clips its own transform, and the shell is still tall mid-transition — so `CollapsibleHeaderCollapsedLayer` wraps the
  collapsed layer in a static `box-none` band of `collapsedHeight` with `overflow: 'hidden'`, and the motion resolver
  defaults an omitted `collapsedTranslateY` to `collapsedHeight`. The animation hook is untouched: roll reuses the
  fade's translate/opacity worklets and the pointer-event/accessibility handoff. The roll is scroll-linked (user
  initiated), so it is not gated on reduced motion; the provider's snap already is.
- `motion` is additive and partial; missing fields resolve against `DefaultCollapsibleHeaderMotionConfig` (public)
  before validation, so omitted options preserve existing behavior. The one derived field is
  `pointerEventsSwitchProgress`: omitted, it resolves to `(collapsedOpacityStartProgress + expandedOpacityEndProgress) / 2`
  from the already-resolved thresholds, so pointer events and the accessibility tree never move to a layer that is
  still transparent. A fixed switch point cannot satisfy that for every threshold pair, and the exported preset keeps
  its literal `0.5` so spreading it stays byte-compatible. The derived midpoint alone is not sufficient either: for
  equal or inverted thresholds it lands exactly where the expanded layer reaches zero opacity, so
  `useCollapsibleHeaderAnimatedLayers` additionally requires the expanded layer to still be painted before it may own
  hit testing or the accessibility tree — one `expandedOwnsInteraction` derived value feeds both, keeping them in sync.
- Per-layer accessibility state rides on `useAnimatedProps`, the same worklet channel as the animated `pointerEvents`
  style, so the switch costs no React render. Opacity is not an accessibility signal everywhere (VoiceOver skips alpha-0
  views; TalkBack and web screen readers do not), so the inert layer must be hidden explicitly.
  `getCollapsibleHeaderLayerAccessibilityProps` is platform-split: native emits the `accessibilityElementsHidden` +
  `importantForAccessibility` pair, because RN expands `aria-hidden` only inside the JS `View` component (native-side
  expansion is behind the off-by-default `enableNativeViewPropTransformations` flag) and animated-prop commits bypass
  that component; the `.web.ts` variant emits `aria-hidden`, the only one of these props react-native-web forwards to
  the DOM. The `.web` file is mapped through the `package.json` `browser` field for both dist trees, and the `build`
  script runs `rewrite-esm-extensions.mjs` because bob leaves specifiers with platform variants extensionless.
  Resolvers read `browser` replacements from the nearest `package.json`, which inside `dist` is bob's per-tree
  `{"type": ...}` marker, so `build` also runs `write-browser-field-markers.mjs` to mirror the root map, rebased, into
  `dist/module/package.json` and `dist/commonjs/package.json`, plus a `react-native` map pinning each source to itself
  because Expo's Metro reads `browser` on iOS and Android too; `bun run assert:pack` checks the markers.
- Worklet bodies use plain `=== null` checks — `@rnw-community/shared` guards are not workletized and must not be
  called on the UI runtime.
- `react`, `react-native`, and `react-native-reanimated` remain peer dependencies. Never bundle a second Reanimated copy.
- Every React and React Native devDependency is pinned to an exact version, identical across the whole monorepo (the
  `overrides:` block in the root `package.json` repeats the core ones). Bun's isolated linker resolves each version descriptor on
  its own and keeps every resolved version in its own store directory, so one stray range gives this
  package its own `node_modules/react`; `react-compiler-runtime` then imports that second copy,
  whose dispatcher is null during the host render, and every compiled component throws
  `TypeError: Cannot read property 'useMemoCache' of null` at runtime while unit tests stay green.
- The Reanimated peer floor is `4.1.0` and the `react-native` floor is `0.78`, the oldest React Native Reanimated 4.1
  supports per its compatibility table. The `Reanimated compatibility` leg in `.github/workflows/pr.yml` is a type and
  JS-API check, not a native-runtime proof: it swaps the Reanimated/Worklets JS packages while the workspace stays on
  its own React Native version, then typechecks against 4.1.x and runs typecheck plus the full Vitest suites against
  4.2.x (Reanimated 4.1's `getAnimatedStyle` test helper throws on `undefined` style-array entries, so the suites
  cannot run there). `scrollTo` and `useScrollOffset` take an explicit `<Component>` type argument because 4.1 infers
  `never` from `CollapsibleHeaderScrollRef`'s extra call signature. Reanimated 3 lacks `useScrollOffset` and a named
  `createAnimatedComponent`; 4.0 types the `useScrollOffset` ref as a scroll view. Raise the floors and the leg
  together. Runtime code uses only the compiler-safe `.get()`/`.set()` shared-value accessors.
- Modern-React posture: the React Compiler owns memoization (no manual `useMemo`/`useCallback`/`React.memo`), state is
  derived during render (worklets are pure functions of `scrollY`), and the only `useEffect` syncs the snap registry —
  an external store, the sanctioned effect use. React 19-only syntax (`use()`, `<Context>` as provider, ref-callback
  cleanups) is deliberately absent while the peer floor is `react >=18`; React 19 consumers still get the precompiled
  memoized output.
- Public exports carry the repository-standard one-sentence TSDoc and canonical readme `@see` link; exported interface
  members carry one-line TSDoc with `@defaultValue` where a default applies.
- Tests must retain at least 99.9% statements, branches, functions, and lines coverage, and the whole Vitest suite runs
  through `babel-plugin-react-compiler` (`babel.config.js`, applied by `vitest-native`'s `projectBabel: 'always'`) with `panicThreshold: 'all_errors'` — a Rules-of-React violation anywhere in
  src (specs included) fails the suite.

## Publication pipeline (react-native-builder-bob)

Declaration generation passes the pinned `tsrs` binary (`../../node_modules/.bin/tsrs`) as bob's explicit `tsc` option. Babel owns JavaScript output.

The package builds with `react-native-builder-bob` — the React Native library standard — configured in
`package.json` under `react-native-builder-bob`:

- targets: `["module", { esm: true }]` → `dist/module` (real ESM: bob rewrites relative specifiers with `.js`
  extensions and writes the `{"type":"module"}` marker), `["commonjs", { esm: true }]` → `dist/commonjs` (with the
  `{"type":"commonjs"}` marker), and `typescript` → `dist/typescript/module` + `dist/typescript/commonjs` declaration
  trees (from `tsconfig.build.json`, which excludes specs).
- React Compiler ships in both dist trees via `babel.config.bob.js` (bob's babel preset plus
  `babel-plugin-react-compiler` with `panicThreshold: 'all_errors'` and `target: '18'`); `react-compiler-runtime`
  is a runtime dependency. Every module — components and hooks — is memoized, and
  `scripts/assert-react-compiler-output.mjs` fails the build if either tree lacks compiler output.
- `'worklet'` directives pass through untouched (bob never minifies); the consumer app's worklets plugin compiles
  them, exactly as with hand-written Reanimated libraries.
- `scripts/assert-esm-extensions.mjs` still enforces the extension invariant on `dist/module`, and the `build`
  script starts with `rm -rf ./dist` so a failed pass never leaves a stale tree behind.

`exports` points `import` at `dist/module` (+ `dist/typescript/module` types) and `require` at `dist/commonjs`
(+ `dist/typescript/commonjs` types), types-first in each condition. The NodeNext check must pass before publishing.
`llms.txt` ships in the npm package (`files` array) as the agent-facing summary.

## Example app and E2E

`packages/react-native-collapsible-header-example` (private, mirrors `react-native-payments-example`) carries the
runnable demo — provider wiring, snap, overscroll stretch, progress-driven slot animation, persistent actions — on
Expo and bare React Native targets, and the root `e2e/tests/collapsible-header-media` suite records
`docs/collapsible-header-demo.gif`, embedded in this package's readme, through `docs-media.yml`. Its e2e suite is the root
`e2e/tests/collapsible-header`.
