import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { ThemeColor, withAlpha } from '../theme-tokens'

const ARCO_CSS = readFileSync(
  join(process.cwd(), 'node_modules/@arco-design/web-react/dist/css/arco.css'),
  'utf8',
)

/** name → first light-theme definition value, e.g. `primary-6` → `var(--arcoblue-6)`. */
function arcoDefinitions(): Map<string, string> {
  const defs = new Map<string, string>()
  for (const match of ARCO_CSS.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    const [, name, value] = match
    if (name && value && !defs.has(name)) defs.set(name, value.trim())
  }
  return defs
}

/** Follows `var(--x)` chains until a concrete value. */
function resolve(defs: Map<string, string>, name: string): string | null {
  let value = defs.get(name) ?? null
  for (let depth = 0; value && depth < 10; depth++) {
    const alias = value.match(/^var\(--([a-z0-9-]+)\)$/)
    if (!alias?.[1]) return value
    value = defs.get(alias[1]) ?? null
  }
  return value
}

const RGB_TRIPLET = /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/
const tokens = Object.entries(ThemeColor)

describe('ThemeColor', () => {
  const defs = arcoDefinitions()

  it.each(tokens)('%s references a variable Arco actually defines', (_key, token) => {
    const name = token.match(/var\(--([a-z0-9-]+)\)/)?.[1]
    expect(name).toBeTruthy()
    expect(resolve(defs, name ?? '')).not.toBeNull()
  })

  it.each(tokens)('%s uses rgb() exactly when the variable is a bare RGB triplet', (_key, token) => {
    const name = token.match(/var\(--([a-z0-9-]+)\)/)?.[1] ?? ''
    const isTriplet = RGB_TRIPLET.test(resolve(defs, name) ?? '')
    expect(token.startsWith('rgb(var(')).toBe(isTriplet)
  })

  it('has no duplicate values (each token is a distinct role)', () => {
    const values = tokens.map(([, v]) => v)
    expect(new Set(values).size).toBe(values.length)
  })
})

describe('withAlpha', () => {
  it('wraps a hex data color in color-mix', () => {
    expect(withAlpha('#3B82F6', 13)).toBe('color-mix(in srgb, #3B82F6 13%, transparent)')
  })

  it('works with theme tokens (which hex-alpha concatenation cannot)', () => {
    expect(withAlpha(ThemeColor.Primary, 20)).toBe(
      'color-mix(in srgb, rgb(var(--primary-6)) 20%, transparent)',
    )
  })

  it('rounds and clamps the percentage', () => {
    expect(withAlpha('#000', 12.6)).toContain(' 13%')
    expect(withAlpha('#000', -5)).toContain(' 0%')
    expect(withAlpha('#000', 250)).toContain(' 100%')
  })
})
