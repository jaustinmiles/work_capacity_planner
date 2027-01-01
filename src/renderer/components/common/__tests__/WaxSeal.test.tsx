import { describe, it, expect, beforeEach } from 'vitest'
import { render } from '@testing-library/react'
import { SkinId } from '@shared/enums'
import { useLayoutStore } from '../../../store/useLayoutStore'
import { WaxSeal, WaxSealClass } from '../WaxSeal'
import { SkinOrnamentDefs } from '../../layout/SkinOrnamentDefs'
import { InkFilterId } from '../../../theme/skins'

describe('WaxSeal', () => {
  beforeEach(() => {
    useLayoutStore.setState({ skin: SkinId.Ledger })
  })

  it('renders quietly by default (no stamp animation for already-finished items)', () => {
    const { getByTestId } = render(<WaxSeal />)
    const seal = getByTestId('wax-seal')
    expect(seal.classList.contains(WaxSealClass.Base)).toBe(true)
    expect(seal.classList.contains(WaxSealClass.Stamp)).toBe(false)
  })

  it('plays the stamp animation when stamping', () => {
    const { getByTestId } = render(<WaxSeal stamping />)
    expect(getByTestId('wax-seal').classList.contains(WaxSealClass.Stamp)).toBe(true)
  })

  it('is decorative (hidden from assistive tech — the checkbox carries the state)', () => {
    const { getByTestId } = render(<WaxSeal />)
    expect(getByTestId('wax-seal').getAttribute('aria-hidden')).toBe('true')
  })

  it('gives each seal its own gradient id so multiple seals never collide', () => {
    const { container } = render(<><WaxSeal /><WaxSeal /></>)
    const ids = Array.from(container.querySelectorAll('radialGradient')).map((g) => g.id)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  it('only references the ink filter when the skin mounts it (a dangling filter hides the element)', () => {
    useLayoutStore.setState({ skin: SkinId.Default })
    const { container } = render(<WaxSeal />)
    expect(container.querySelector('g')?.getAttribute('filter')).toBeNull()
  })
})

describe('SkinOrnamentDefs', () => {
  it('mounts the ink filters for the Ledger', () => {
    useLayoutStore.setState({ skin: SkinId.Ledger })
    const { container } = render(<SkinOrnamentDefs />)
    expect(container.querySelector(`#${InkFilterId.Rough}`)).not.toBeNull()
  })

  it('renders nothing for skins without ornaments', () => {
    useLayoutStore.setState({ skin: SkinId.Default })
    const { container } = render(<SkinOrnamentDefs />)
    expect(container.innerHTML).toBe('')
  })
})
