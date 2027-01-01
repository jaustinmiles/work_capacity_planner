import { ArcoThemeMode, SkinId } from '@shared/enums'
import { DEFAULT_LEXICON, LEDGER_LEXICON, type Lexicon } from './lexicon'

/**
 * Skin registry — the ONE place a skin is defined. A skin's colors/fonts/elevation live in
 * CSS (`body[data-skin='<id>']` overriding Arco + theme.css variables, see skins/*.css);
 * this config holds what JS needs: the Arco color mode it builds on and its wording.
 * Adding a skin = one SkinId + one entry here + (optionally) one stylesheet.
 */
export interface SkinDefinition {
  label: string
  description: string
  /** Arco's base mode the skin's CSS overrides layer on top of. */
  arcoTheme: ArcoThemeMode
  lexicon: Lexicon
}

export const SKIN_CONFIG: Record<SkinId, SkinDefinition> = {
  [SkinId.Default]: {
    label: 'Default',
    description: 'Clean light interface',
    arcoTheme: ArcoThemeMode.Light,
    lexicon: DEFAULT_LEXICON,
  },
  [SkinId.Dark]: {
    label: 'Dark',
    description: 'Low-light interface',
    arcoTheme: ArcoThemeMode.Dark,
    lexicon: DEFAULT_LEXICON,
  },
  [SkinId.Ledger]: {
    label: "Adventurer's Ledger",
    description: 'Parchment, ink and wax — your work as a quest journal',
    arcoTheme: ArcoThemeMode.Light,
    lexicon: LEDGER_LEXICON,
  },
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
