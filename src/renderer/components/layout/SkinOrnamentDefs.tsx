import React from 'react'
import { useSkinFeature } from '../../hooks/useSkinTheme'
import { InkFilterId, SkinFeature } from '../../theme/skins'

/**
 * Turbulence frequency: lower = longer, gentler wobbles along a line. Kept low (with few octaves)
 * because high-frequency noise displaces parts of a thin line onto empty pixels and tears gaps in it.
 */
const ROUGH_BASE_FREQUENCY = 0.018
const ROUGH_OCTAVES = 2
/** Max pixel displacement: enough to read as a pen line, small enough to keep text boxes aligned. */
const ROUGH_SCALE = 2.2
/** Fixed seed so the wobble is stable across renders (no shimmer). */
const ROUGH_SEED = 4
/**
 * Displacement moves pixels in whole-pixel steps, so a gentle wobble renders as a staircase.
 * A sub-pixel blur smooths the steps — and reads as ink bleeding slightly into paper.
 */
const INK_BLEED_BLUR = 0.45

/**
 * Document-level SVG filter definitions that skin stylesheets reference with
 * `filter: url(#…)`. Rendered only for skins that ask for them; filters are applied to
 * decorative pseudo-elements (borders), never to text.
 */
export function SkinOrnamentDefs(): React.ReactElement | null {
  const enabled = useSkinFeature(SkinFeature.InkFilters)
  if (!enabled) return null

  return (
    <svg width={0} height={0} aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <filter id={InkFilterId.Rough} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency={ROUGH_BASE_FREQUENCY}
            numOctaves={ROUGH_OCTAVES}
            seed={ROUGH_SEED}
            result="noise"
          />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale={ROUGH_SCALE} xChannelSelector="R" yChannelSelector="G" result="displaced" />
          <feGaussianBlur in="displaced" stdDeviation={INK_BLEED_BLUR} />
        </filter>
      </defs>
    </svg>
  )
}
