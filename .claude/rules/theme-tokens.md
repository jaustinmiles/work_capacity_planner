# Theme tokens — how colors work in the renderer

> Added 2026-12-30 (branch `feature/theme-tokens`). Phase 0 of the skin system (the first skin is
> "Adventurer's Ledger": parchment/ink/wax-seal, story-game-menu wording). Rationale + phases:
> `.claude/decisions/2026-12-30-theme-tokens-and-skins.md`.

## The rule

**No hex literals for UI chrome in components.** Use `ThemeColor` from
`src/renderer/theme/theme-tokens.ts`. Every member resolves to an Arco CSS variable, so Arco's dark
theme and future skins (`body[data-skin]` variable overrides) re-color the whole app from one place.
Translucency = `withAlpha(color, percent)` (CSS `color-mix`) — never hex-alpha concatenation
(`${color}20`), which breaks for anything that isn't a 6-digit hex.

`theme-tokens.test.ts` proves every token references a variable Arco actually defines, in the right
form. **Arco palette steps (`--primary-6`, `--purple-6`, …) are bare RGB triplets** and must be
`rgb(var(--x))`; semantic vars (`--color-text-3`, `--color-primary-light-1`) are used as `var(--x)`.
`var(--color-primary-6)` / `--color-success-6` / `--color-warning-6` / `--color-danger-6` /
`--color-orangered-6` **do not exist** (that bug was in ~30 call sites before this migration).

## What stays hex (data colors)

User-chosen, persisted colors and the preset palettes users pick them from: task-type colors
(`getTypeColor()`), endeavor colors, time-sink colors, `COLOR_PALETTE` in `TaskTypeManager`,
`COLOR_OPTIONS` in `EndeavorForm`, the palette in `TimeSinkManager`, `ENDEAVOR_COLOR_PALETTE`, the
example JSON in `prompts/`. Also values fed into hex math (e.g. `RadarChart.getAverageColor`
averages hex type colors) — a token can't be averaged in JS. Data colors are never overridden by a
skin; a skin may only change how they're *drawn*.

## Hex → token mapping (decide by ROLE, not just value)

The app mixed three palettes (Arco, Ant Design, Tailwind). They collapse onto Arco semantics:

| Role / old values | Token |
|---|---|
| Body text: `#1D2129 #333 #000(text) #1A1A2E` | `TextPrimary` |
| Secondary text: `#4E5969 #666 #595959 #4A5568 #6B7280` | `TextSecondary` |
| Muted text/icons/labels: `#86909C #8C8C8C #999 #808080 #9CA3AF #747D8C` | `TextTertiary` |
| Disabled/placeholder text: `#C9CDD4 #BFBFBF #CCC` (as text) | `TextDisabled` |
| White text/icon ON a colored fill: `#FFF` | `TextOnAccent` |
| Card/panel/row background: `#FFF #FFFFFF` | `BgSurface` |
| Light fills / wells / hover / inactive bg: `#F7F8FA #F5F5F5 #FAFAFA #FAFBFC #F8F9FA #F8F8F8 #F5F7FA` | `FillSubtle` |
| Slightly stronger fill: `#F2F3F5 #F0F0F0 #EFF3F8` (as bg) | `FillMuted` |
| Hairline divider: `#F2F3F5 #F0F0F0` (as border) | `BorderSubtle` |
| Standard border / grid line: `#E5E6EB #E5E5E5 #E5E8EF #E5E6E8 #DDD #E0E0E0 #E2E2E2` | `Border` |
| Strong border / inactive outline: `#C9CDD4 #BFBFBF #D9D9D9 #CCC #D0D0D0 #D4D4D8` | `BorderStrong` |
| Gray strokes/edges/axes: `#86909C` used as a line | `BorderEmphasis` |
| Brand/blue/selection/link: `#165DFF #1890FF #3370FF #3491FA #4080FF #4169E1 #4A90D9` (UI) | `Primary` (hover `PrimaryHover`) |
| Light blue bg: `#E8F3FF #E6F7FF #F0F5FF #F0F9FF #F5F6FF #F0F0FF` | `PrimaryLight` |
| Light blue border: `#91D5FF` | `PrimaryLightBorder` |
| Green/done/success: `#00B42A #52C41A #10B981 #4CAF50 #27AE60` | `Success` (dark `#137C31` → `SuccessStrong`) |
| Light green bg / border: `#F6FFED #F0FFF0` / `#B7EB8F` | `SuccessLight` / `SuccessLightBorder` |
| Orange/waiting/warning: `#FF7D00 #FAAD14 #FA8C16 #F59E0B #FF8C00 #FFA500 #FFA502` | `Warning` |
| Light orange bg / border: `#FFF7E6 #FFFBE6 #FFF7E8 #FFFBF0 #FFFBF5 #FFF1E8` / `#FFE58F #FFD591` | `WarningLight` / `WarningLightBorder` |
| Red/error/overdue/blocked: `#F53F3F #FF4D4F #EF4444 #F5222D #FF4757 #E8453C #FF6B6B` | `Danger` |
| Light red bg / border: `#FFF2F0 #FFF0F0 #FFF5F5` / `#FFCCC7` | `DangerLight` / `DangerLightBorder` |
| Orange-red (hard block, urgent): `#F77234 #FF7A45 #F97316` | `AccentOrangeRed` |
| Gold/yellow (soft block, highlight, trophy): `#F7BA1E #FFD700` | `AccentGold` |
| Purple (meetings, long break, workflows): `#722ED1 #9B59B6 #8B5CF6 #A855F7 #B71DE8 #6366F1 #5865F2` | `AccentPurple` (bg `#F9F0FF` → `AccentPurpleLight`, border `#D3ADF7` → `AccentPurpleBorder`) |
| Cyan/teal (breaks): `#13C2C2 #06B6D4 #14B8A6 #4ECDC4 #45B7D1` | `AccentCyan` |
| Pink/magenta: `#EB2F96 #EC4899` | `AccentMagenta` |
| Lime: `#84CC16` | `AccentLime` |
| Slate (blocked time, neutral category): `#64748B` | `AccentSlate` |

Existing raw `var(--color-…)` strings → the matching `ThemeColor` (e.g. `var(--color-text-3)` →
`TextTertiary`, `var(--color-border)` → `Border`, `var(--color-fill-2)` → `FillMuted`). Dynamic
`var(--color-${status}-6)` → a typed `Record<Status, ThemeColor>` map.

## Gotchas

- SVG presentation attributes accept tokens (`fill={ThemeColor.Border}`) — verified in Chromium.
  There is no `<canvas>` drawing in the renderer.
- A token passed into Arco props (`<Tag color>`, `<Progress color>`, `<Badge color>`) works: Arco
  applies non-preset colors as inline styles.
- `rgba(0,0,0,…)` shadows/overlays are NOT tokenized yet (Phase 1: skin-specific shadow vars).
- Stylesheets (`*.css`) use the same Arco variables directly.
