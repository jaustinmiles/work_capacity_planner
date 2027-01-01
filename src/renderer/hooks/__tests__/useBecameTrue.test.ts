import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useBecameTrue } from '../useBecameTrue'

describe('useBecameTrue', () => {
  it('stays false for a value that is already true on mount', () => {
    const { result } = renderHook(({ value }) => useBecameTrue(value), { initialProps: { value: true } })
    expect(result.current).toBe(false)
  })

  it('turns true when the value flips false → true after mount', () => {
    const { result, rerender } = renderHook(({ value }) => useBecameTrue(value), { initialProps: { value: false } })
    expect(result.current).toBe(false)
    rerender({ value: true })
    expect(result.current).toBe(true)
  })

  it('stays true across unrelated re-renders (the animation is not cut short)', () => {
    const { result, rerender } = renderHook(({ value }) => useBecameTrue(value), { initialProps: { value: false } })
    rerender({ value: true })
    rerender({ value: true })
    expect(result.current).toBe(true)
  })

  it('resets when the value goes back to false, and re-arms', () => {
    const { result, rerender } = renderHook(({ value }) => useBecameTrue(value), { initialProps: { value: false } })
    rerender({ value: true })
    rerender({ value: false })
    expect(result.current).toBe(false)
    rerender({ value: true })
    expect(result.current).toBe(true)
  })

  it('counts a true-on-mount value once it has been false', () => {
    const { result, rerender } = renderHook(({ value }) => useBecameTrue(value), { initialProps: { value: true } })
    rerender({ value: false })
    rerender({ value: true })
    expect(result.current).toBe(true)
  })
})
