import React, { useId } from 'react'
import { ThemeColor } from '../../theme/theme-tokens'
import { useSkinFeature } from '../../hooks/useSkinTheme'
import { InkFilterId, SkinFeature } from '../../theme/skins'

/** CSS hooks defined in theme/ornaments.css. */
export enum WaxSealClass {
  Base = 'tp-wax-seal',
  /** Plays the stamp-down animation (skipped under prefers-reduced-motion). */
  Stamp = 'tp-wax-seal--stamp',
}

const DEFAULT_SIZE_PX = 26
const VIEWBOX = 50
const CENTER = VIEWBOX / 2
const WAX_RADIUS = 22
const RING_RADIUS = 15.5

interface WaxSealProps {
  /** Play the stamp animation (use for a just-completed item, not for items already done). */
  stamping?: boolean
  size?: number
}

/**
 * A wax seal in the active skin's danger ink (rubric vermilion in the Ledger).
 * Decorative: completion state is already conveyed by the item's checkbox, so it's aria-hidden.
 */
export function WaxSeal({ stamping = false, size = DEFAULT_SIZE_PX }: WaxSealProps): React.ReactElement {
  const gradientId = `tp-wax-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const inkFilters = useSkinFeature(SkinFeature.InkFilters)
  const className = stamping ? `${WaxSealClass.Base} ${WaxSealClass.Stamp}` : WaxSealClass.Base

  return (
    <svg
      className={className}
      data-testid="wax-seal"
      width={size}
      height={size}
      viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={gradientId} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor={ThemeColor.Danger} />
          <stop offset="100%" stopColor={ThemeColor.DangerStrong} />
        </radialGradient>
      </defs>
      <g filter={inkFilters ? `url(#${InkFilterId.Rough})` : undefined}>
        <circle cx={CENTER} cy={CENTER} r={WAX_RADIUS} fill={`url(#${gradientId})`} />
        <circle cx={CENTER} cy={CENTER} r={RING_RADIUS} fill="none" stroke={ThemeColor.DangerStrong} strokeWidth={1.6} />
      </g>
      <path
        d="M17 25.5 l5.5 5.5 l11 -12"
        fill="none"
        stroke={ThemeColor.TextOnAccent}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
