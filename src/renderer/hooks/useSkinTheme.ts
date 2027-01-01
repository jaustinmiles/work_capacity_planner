import { useEffect, useMemo } from 'react'
import type { ViewType } from '@shared/enums'
import { useSkin } from '../store/useLayoutStore'
import { SKIN_CONFIG, applySkinToElement, skinHasFeature, type SkinFeature } from '../theme/skins'
import type { LexiconTerm } from '../theme/lexicon'

/**
 * Keeps `<body>` in sync with the persisted skin. Mount once, at the app root.
 * (Attributes on body are the contract Arco's dark theme and the skin stylesheets select on.)
 */
export function useApplySkin(): void {
  const skin = useSkin()
  useEffect(() => {
    applySkinToElement(document.body, skin)
  }, [skin])
}

export interface LexiconLookup {
  view: (view: ViewType) => string
  term: (term: LexiconTerm) => string
}

/** The active skin's wording — re-renders consumers when the skin changes. */
export function useLexicon(): LexiconLookup {
  const skin = useSkin()
  return useMemo((): LexiconLookup => {
    const { lexicon } = SKIN_CONFIG[skin]
    return {
      view: (view: ViewType): string => lexicon.views[view],
      term: (term: LexiconTerm): string => lexicon.terms[term],
    }
  }, [skin])
}

/** Whether the active skin turns on an ornament (wax seals, ink filters, …). */
export function useSkinFeature(feature: SkinFeature): boolean {
  const skin = useSkin()
  return skinHasFeature(skin, feature)
}
