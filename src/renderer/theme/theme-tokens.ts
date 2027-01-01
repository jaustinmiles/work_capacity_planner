/**
 * Semantic color tokens for the renderer.
 *
 * Every UI-chrome color in a component goes through `ThemeColor` — never a hex literal.
 * Each member resolves to an Arco Design CSS variable, so:
 *   - Arco's dark theme (`body[arco-theme='dark']`) re-colors everything for free, and
 *   - a skin re-colors everything by overriding those variables on `body[data-skin]`.
 *
 * Arco exposes two kinds of variables and they are NOT interchangeable:
 *   - semantic colors (`--color-text-3`, `--color-border-2`, `--color-primary-light-1`) are complete
 *     CSS colors → used as `var(--x)`;
 *   - palette steps (`--primary-6`, `--purple-6`) are bare RGB triplets (`22,93,255`) → must be
 *     wrapped as `rgb(var(--x))`. (`var(--color-primary-6)` does not exist and renders as nothing.)
 * This enum encodes the right form once so call sites cannot get it wrong.
 *
 * NOT for data colors: user-chosen task-type / endeavor / time-sink colors (and the preset
 * palettes users pick them from) are persisted hex values and stay hex.
 */
export enum ThemeColor {
  // ── Text ────────────────────────────────────────────────────────────────
  TextPrimary = 'var(--color-text-1)',
  TextSecondary = 'var(--color-text-2)',
  TextTertiary = 'var(--color-text-3)',
  TextDisabled = 'var(--color-text-4)',
  /** Text/icons drawn on top of a saturated fill (e.g. white on a primary button). */
  TextOnAccent = 'var(--color-white)',

  // ── Surfaces ────────────────────────────────────────────────────────────
  /** App/page background. */
  BgPage = 'var(--color-bg-1)',
  /** Cards, panels, rows — the default "white" surface. */
  BgSurface = 'var(--color-bg-2)',
  BgElevated = 'var(--color-bg-3)',
  BgPopup = 'var(--color-bg-popup)',
  /** Subtle tinted fills (hover rows, wells, disabled/inactive areas), lightest → strongest. */
  FillSubtle = 'var(--color-fill-1)',
  FillMuted = 'var(--color-fill-2)',
  FillStrong = 'var(--color-fill-3)',
  FillStronger = 'var(--color-fill-4)',

  // ── Borders / dividers / grid lines ──────────────────────────────────────
  BorderSubtle = 'var(--color-border-1)',
  Border = 'var(--color-border-2)',
  BorderStrong = 'var(--color-border-3)',
  BorderEmphasis = 'var(--color-border-4)',

  // ── Brand & status (main / hover / light background / light border) ──────
  Primary = 'rgb(var(--primary-6))',
  PrimaryHover = 'rgb(var(--primary-5))',
  PrimaryStrong = 'rgb(var(--primary-7))',
  PrimaryLight = 'var(--color-primary-light-1)',
  PrimaryLightBorder = 'var(--color-primary-light-3)',
  PrimaryLightStrong = 'var(--color-primary-light-4)',

  Success = 'rgb(var(--success-6))',
  SuccessStrong = 'rgb(var(--success-7))',
  SuccessLight = 'var(--color-success-light-1)',
  SuccessLightBorder = 'var(--color-success-light-3)',
  SuccessLightStrong = 'var(--color-success-light-4)',

  Warning = 'rgb(var(--warning-6))',
  WarningStrong = 'rgb(var(--warning-7))',
  WarningLight = 'var(--color-warning-light-1)',
  WarningLightBorder = 'var(--color-warning-light-3)',

  Danger = 'rgb(var(--danger-6))',
  DangerStrong = 'rgb(var(--danger-7))',
  DangerLight = 'var(--color-danger-light-1)',
  DangerLightBorder = 'var(--color-danger-light-3)',

  // ── Accents: extra hues for categorical UI states (meetings, breaks, long breaks, …) ──
  AccentPurple = 'rgb(var(--purple-6))',
  AccentPurpleLight = 'rgb(var(--purple-1))',
  AccentPurpleBorder = 'rgb(var(--purple-3))',
  AccentCyan = 'rgb(var(--cyan-6))',
  AccentCyanLight = 'rgb(var(--cyan-1))',
  AccentOrangeRed = 'rgb(var(--orangered-6))',
  AccentGold = 'rgb(var(--gold-6))',
  AccentGoldLight = 'rgb(var(--gold-1))',
  AccentMagenta = 'rgb(var(--magenta-6))',
  AccentLime = 'rgb(var(--lime-6))',
  AccentSlate = 'rgb(var(--gray-7))',

  // ── Overlays ─────────────────────────────────────────────────────────────
  /** Dark floating label/tooltip background (Arco flips it appropriately per theme). */
  TooltipBg = 'var(--color-tooltip-bg)',
  /** Faint darkening wash for hover/striping over any surface. */
  OverlayHover = 'var(--tp-overlay-hover)',
}

/**
 * Elevation tokens (`box-shadow` values). Defined in `theme.css` on one shadow-color
 * triplet, so a skin re-tints every shadow with a single `--tp-shadow-color` override.
 * Colored glows (e.g. an active-step halo) stay inline via `withAlpha(ThemeColor.X, n)`.
 */
export enum ThemeShadow {
  /** Resting cards, nodes, chips. */
  Subtle = 'var(--tp-shadow-subtle)',
  /** Hovered / selected cards, toolbars. */
  Raised = 'var(--tp-shadow-raised)',
  /** Popovers, floating panels, dragged items. */
  Floating = 'var(--tp-shadow-floating)',
  /** Side panels casting onto the content edge. */
  Edge = 'var(--tp-shadow-edge)',
}

const PERCENT_MIN = 0
const PERCENT_MAX = 100

/**
 * Translucent version of any CSS color — a hex data color OR a `ThemeColor` token.
 * Replaces hex-alpha string concatenation (`${color}20`), which silently breaks for
 * anything that isn't a 6-digit hex.
 *
 * @param color   any CSS color (`#3B82F6`, `ThemeColor.Primary`, …)
 * @param percent opacity 0–100 (hex alpha `NN` ≈ `round(0xNN / 255 * 100)`, e.g. `20` → 13)
 */
export function withAlpha(color: string, percent: number): string {
  const clamped = Math.min(PERCENT_MAX, Math.max(PERCENT_MIN, Math.round(percent)))
  return `color-mix(in srgb, ${color} ${clamped}%, transparent)`
}
