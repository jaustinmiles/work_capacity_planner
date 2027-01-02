import { ArcoThemeMode, SkinId } from '@shared/enums'
import { DEFAULT_LEXICON, LEDGER_LEXICON, type Lexicon } from './lexicon'
import './fonts'

/**
 * Skin registry — the ONE place a skin is defined. A skin's colors/fonts/elevation live in
 * CSS (`body[data-skin='<id>']` overriding Arco + theme.css variables, see skins/*.css);
 * this config holds what JS needs: the Arco color mode it builds on and its wording.
 * Adding a skin = one SkinId + one entry here + (optionally) one stylesheet.
 */
/**
 * Ornaments that need JS/markup (not just CSS variables). Pure-CSS treatments (ribbon tabs,
 * paper grain) live in the skin stylesheet and need no flag.
 */
export enum SkinFeature {
  /** Mount the SVG filter defs (`#tp-ink-rough`) that hand-inked CSS borders use. */
  InkFilters = 'inkFilters',
  /** Completed quests get a wax seal stamped beside them. */
  WaxSealCompletion = 'waxSealCompletion',
  /** Synthesized UI sounds (page turn, wax stamp) — still only when the user enables sound. */
  Sounds = 'sounds',
}

export interface SkinDefinition {
  label: string
  description: string
  /** Arco's base mode the skin's CSS overrides layer on top of. */
  arcoTheme: ArcoThemeMode
  lexicon: Lexicon
  features: SkinFeature[]
}

export const SKIN_CONFIG: Record<SkinId, SkinDefinition> = {
  [SkinId.Default]: {
    label: 'Default',
    description: 'Clean light interface',
    arcoTheme: ArcoThemeMode.Light,
    lexicon: DEFAULT_LEXICON,
    features: [],
  },
  [SkinId.Dark]: {
    label: 'Dark',
    description: 'Low-light interface',
    arcoTheme: ArcoThemeMode.Dark,
    lexicon: DEFAULT_LEXICON,
    features: [],
  },
  [SkinId.Ledger]: {
    label: "Adventurer's Ledger",
    description: 'Parchment, ink and wax — your work as a quest journal',
    arcoTheme: ArcoThemeMode.Light,
    lexicon: LEDGER_LEXICON,
    features: [SkinFeature.InkFilters, SkinFeature.WaxSealCompletion, SkinFeature.Sounds],
  },
}

export function skinHasFeature(skin: SkinId, feature: SkinFeature): boolean {
  return SKIN_CONFIG[skin].features.includes(feature)
}

/**
 * Ids of the SVG filters mounted by `SkinOrnamentDefs` (when a skin has `InkFilters`).
 * Skin stylesheets reference them literally, e.g. `filter: url(#tp-ink-rough)`.
 */
export enum InkFilterId {
  /** Slight displacement — makes straight borders look hand-inked. */
  Rough = 'tp-ink-rough',
}

/** Class names skin stylesheets hook motion onto (markup is skin-agnostic; only CSS reacts). */
export enum OrnamentClass {
  /** Wraps the active view; re-keyed per view so a skin can animate the "page" arriving. */
  ViewPage = 'tp-view-page',
}

/** Display order for pickers. */
export const SKIN_ORDER: SkinId[] = [SkinId.Default, SkinId.Dark, SkinId.Ledger]

/** Attribute the skin stylesheets select on. */
export const SKIN_ATTRIBUTE = 'data-skin'
/** Attribute Arco's dark theme selects on (`body[arco-theme='dark']`). */
export const ARCO_THEME_ATTRIBUTE = 'arco-theme'

/**
 * Reflects a skin onto the document root element (the body): the `data-skin` hook for skin
 * CSS, and Arco's `arco-theme` attribute for the base color mode. Idempotent.
 */
export function applySkinToElement(element: HTMLElement, skin: SkinId): void {
  element.setAttribute(SKIN_ATTRIBUTE, skin)
  if (SKIN_CONFIG[skin].arcoTheme === ArcoThemeMode.Dark) {
    element.setAttribute(ARCO_THEME_ATTRIBUTE, ArcoThemeMode.Dark)
  } else {
    element.removeAttribute(ARCO_THEME_ATTRIBUTE)
  }
}
