import { useEffect, useState } from 'react'

/**
 * True once `value` has flipped from false → true while the component is mounted; resets when
 * it goes false again. A value that is ALREADY true on mount never counts — so a list of
 * long-finished quests renders quietly, and only the one you just completed gets a celebration.
 */
export function useBecameTrue(value: boolean): boolean {
  const [hasSeenFalse, setHasSeenFalse] = useState(!value)
  const [became, setBecame] = useState(false)

  useEffect(() => {
    if (!value) {
      setHasSeenFalse(true)
      setBecame(false)
    } else if (hasSeenFalse) {
      setBecame(true)
    }
  }, [value, hasSeenFalse])

  return became
}
