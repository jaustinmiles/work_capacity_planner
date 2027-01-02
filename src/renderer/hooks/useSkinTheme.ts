import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { ViewType } from '@shared/enums'
import { useLayoutStore, useSkin } from '../store/useLayoutStore'
import { SKIN_CONFIG, SkinFeature, applySkinToElement, skinHasFeature } from '../theme/skins'
import { skinSoundPlayer, type SkinSound } from '../theme/skin-sounds'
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

/**
 * Returns a `play(sound)` that is silent unless the active skin has `SkinFeature.Sounds` AND the
 * user has turned sound effects on.
 */
export function useSkinSound(): (sound: SkinSound) => void {
  const skinMakesSound = useSkinFeature(SkinFeature.Sounds)
  const enabled = useLayoutStore((state) => state.soundEffectsEnabled)
  const audible = skinMakesSound && enabled
  return useCallback((sound: SkinSound): void => {
    if (audible) skinSoundPlayer.play(sound)
  }, [audible])
}

/** Plays `sound` whenever `value` changes after mount (never for the initial value). */
export function useSoundOnChange<T>(value: T, sound: SkinSound): void {
  const play = useSkinSound()
  const previous = useRef(value)
  useEffect(() => {
    if (previous.current === value) return
    previous.current = value
    play(sound)
  }, [value, sound, play])
}
