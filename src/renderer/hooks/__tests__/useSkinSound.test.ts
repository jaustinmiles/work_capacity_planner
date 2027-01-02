import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { SkinId } from '@shared/enums'
import { useLayoutStore } from '../../store/useLayoutStore'
import { skinSoundPlayer, SkinSound } from '../../theme/skin-sounds'
import { useSkinSound, useSoundOnChange } from '../useSkinTheme'

describe('skin sound gating', () => {
  const play = vi.spyOn(skinSoundPlayer, 'play').mockImplementation(() => undefined)

  beforeEach(() => {
    play.mockClear()
    act(() => useLayoutStore.setState({ skin: SkinId.Ledger, soundEffectsEnabled: true }))
  })

  afterEach(() => {
    act(() => useLayoutStore.setState({ skin: SkinId.Default, soundEffectsEnabled: false }))
  })

  it('plays when the skin makes sound and the user enabled it', () => {
    const { result } = renderHook(() => useSkinSound())
    result.current(SkinSound.WaxStamp)
    expect(play).toHaveBeenCalledWith(SkinSound.WaxStamp)
  })

  it('stays silent when the user has not enabled sound (the default)', () => {
    act(() => useLayoutStore.setState({ soundEffectsEnabled: false }))
    const { result } = renderHook(() => useSkinSound())
    result.current(SkinSound.WaxStamp)
    expect(play).not.toHaveBeenCalled()
  })

  it('stays silent on a skin without sounds, even if enabled', () => {
    act(() => useLayoutStore.setState({ skin: SkinId.Default }))
    const { result } = renderHook(() => useSkinSound())
    result.current(SkinSound.WaxStamp)
    expect(play).not.toHaveBeenCalled()
  })

  it('useSoundOnChange is quiet on mount and plays on each change', () => {
    const { rerender } = renderHook(({ value }) => useSoundOnChange(value, SkinSound.PageTurn), { initialProps: { value: 'a' } })
    expect(play).not.toHaveBeenCalled()
    rerender({ value: 'a' })
    expect(play).not.toHaveBeenCalled()
    rerender({ value: 'b' })
    expect(play).toHaveBeenCalledTimes(1)
    expect(play).toHaveBeenCalledWith(SkinSound.PageTurn)
  })
})
