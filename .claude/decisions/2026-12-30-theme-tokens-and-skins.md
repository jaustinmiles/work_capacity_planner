# Decision: Theme tokens on Arco variables, as the foundation for UI skins

**Date**: 2026-12-30
**Feature**: UI skin system. The first skin is "Adventurer's Ledger": parchment, ink and wax seals, styled like a story-game menu. Phase 0 is the token cleanup.
**Status**: Decided

## Context

The developer, a daily user, wants the app to stop feeling "techy" and asked for a story-video-game
menu skin. They chose the Adventurer's Ledger after reviewing a code-only HTML mockup. The game
wording ("Quest Log", "Inventory", "Character Sheet") ships *with* the skin, not as a separate toggle.

A survey of the renderer blocks any skin today:
- 643 hex literals across 77 files, drawn from three palettes (Arco, Ant Design, Tailwind);
- about 1,784 inline style blocks;
- no theme infrastructure (`ConfigProvider` sets only `primaryColor`);
- about 30 call sites using Arco variables that do not exist (`var(--color-primary-6)` and similar).
  Those render as inherited black or transparent.

## Options considered

### Option A: Our own CSS custom-property layer (`--tp-*`), with Arco left as is
- Pros: names fully under our control.
- Cons: Arco components (119 files) would still draw with Arco's variables, so a skin would have to
  define both layers and keep them in sync. It duplicates what Arco already provides.

### Option B: Semantic `ThemeColor` enum over Arco's own variables
- Pros: one variable system. Arco components and our inline styles re-color together. Arco's dark
  theme works for free. A skin is "override Arco's variables on `body[data-skin]`, plus extras".
  This matches the ~150 existing `var(--color-…)` usages.
- Cons: token names are capped by Arco's vocabulary. Skin-only concepts such as shadows, display
  fonts and textures need a small app-level variable set later, which is acceptable.

### Option C: A JS theme object through React context (CSS-in-JS)
- Pros: works with canvas and computed colors.
- Cons: every component re-renders on theme change, it doesn't reach Arco's CSS, and it adds a new
  pattern. There is no canvas in the renderer, and SVG accepts `var()`.

## Decision

Chose **Option B**: simplest, consistent with existing usage, reversible.
`src/renderer/theme/theme-tokens.ts` defines `ThemeColor` (string enum, so no `as`) and `withAlpha`
(CSS `color-mix`, replacing hex-alpha concatenation). A unit test parses `arco.css` and proves
every token references a real variable in the correct form (`rgb()` around palette triplets).

## Tradeoffs

- Collapsing the three palettes onto Arco changes a few default colors slightly. For example,
  Ant Design `#FF4D4F` becomes Arco `#F53F3F`, and Tailwind purple becomes Arco purple. This is
  deliberate: one palette is what makes a skin possible.
- Data colors (task type, endeavor and time-sink colors, and their preset palettes) stay hex. They
  are user data, not chrome.

## Phases

0. ✅ Token cleanup (PR #163): hex → `ThemeColor`, broken variables fixed, CSS files on variables, plus a
   guard test against new hex literals.
1. ✅ Skin plumbing (feature/ledger-skin, stacked on #163) — plus a free Dark skin: `SkinId` enum + config registry, persisted choice, `body[data-skin]`, Arco
   variable overrides, fonts, shadow variables, and the skin lexicon (game wording; the lexicon and
   skin always switch together).
2. ✅ Ledger shell (same branch/PR as phase 1): ribbon-bookmark nav tabs (pure CSS), hand-inked card
   borders (shared `#tp-ink-rough` SVG filter on a `::after` overlay), wax-seal completion stamp on
   completed tasks, lexicon on the Sprint board columns. Ornaments are gated by `SkinFeature` flags
   on the skin config, not by checking the skin id.
3. ✅ Motion and sound (same PR): CSS page-turn per view (`OrnamentClass.ViewPage`, re-keyed per
   view) + ribbon drop, disabled under `prefers-reduced-motion`. Sounds are SYNTHESIZED (Web Audio
   recipes in `theme/skin-sounds.ts`) — no audio assets to source. Sound is **opt-in** (off by
   default, toggle in the Appearance menu) because unexpected audio is jarring for the ADHD audience;
   it is gated by BOTH `SkinFeature.Sounds` and the user toggle.

## Reversibility

Easy. The enum values are plain CSS strings; changing what a token points to is a one-line edit,
and removing the system means replacing the enum values with literals.
