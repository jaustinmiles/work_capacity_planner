import { describe, it, expect, beforeEach } from 'vitest'
import { readdirSync } from 'fs'
import { join } from 'path'
import { ArcoThemeMode, SkinId, ViewType } from '@shared/enums'
import { ARCO_THEME_ATTRIBUTE, SKIN_ATTRIBUTE, SKIN_CONFIG, SKIN_ORDER, SkinFeature, applySkinToElement, skinHasFeature } from '../skins'
import { DEFAULT_LEXICON, LEDGER_LEXICON, LexiconTerm } from '../lexicon'

describe('applySkinToElement', () => {
  let element: HTMLElement

  beforeEach(() => {
    element = document.createElement('body')
  })

  it('tags the element with the skin id for skin stylesheets', () => {
    applySkinToElement(element, SkinId.Ledger)
    expect(element.getAttribute(SKIN_ATTRIBUTE)).toBe(SkinId.Ledger)
  })

  it("turns on Arco's dark theme for dark-based skins", () => {
    applySkinToElement(element, SkinId.Dark)
    expect(element.getAttribute(ARCO_THEME_ATTRIBUTE)).toBe(ArcoThemeMode.Dark)
  })

  it('removes a previous dark theme when switching to a light skin', () => {
    applySkinToElement(element, SkinId.Dark)
    applySkinToElement(element, SkinId.Ledger)
    expect(element.hasAttribute(ARCO_THEME_ATTRIBUTE)).toBe(false)
    expect(element.getAttribute(SKIN_ATTRIBUTE)).toBe(SkinId.Ledger)
  })

  it('is idempotent', () => {
    applySkinToElement(element, SkinId.Default)
    applySkinToElement(element, SkinId.Default)
    expect(element.getAttribute(SKIN_ATTRIBUTE)).toBe(SkinId.Default)
    expect(element.hasAttribute(ARCO_THEME_ATTRIBUTE)).toBe(false)
  })
})

describe('SKIN_CONFIG', () => {
  it('lists every skin exactly once in the picker order', () => {
    expect([...SKIN_ORDER].sort()).toEqual(Object.values(SkinId).sort())
  })

  it('gives every skin a non-empty label for every view and term', () => {
    for (const skin of Object.values(SkinId)) {
      const { lexicon } = SKIN_CONFIG[skin]
      for (const view of Object.values(ViewType)) expect(lexicon.views[view]).toBeTruthy()
      for (const term of Object.values(LexiconTerm)) expect(lexicon.terms[term]).toBeTruthy()
    }
  })

  it('has a stylesheet for every skin that is not a pure Arco mode', () => {
    const sheets = readdirSync(join(process.cwd(), 'src/renderer/theme/skins'))
    const needsSheet = Object.values(SkinId).filter((skin) => SKIN_CONFIG[skin].lexicon !== DEFAULT_LEXICON)
    for (const skin of needsSheet) expect(sheets).toContain(`${skin}.css`)
  })
})

describe('skinHasFeature', () => {
  it('keeps the plain skins unornamented', () => {
    for (const skin of [SkinId.Default, SkinId.Dark]) {
      for (const feature of Object.values(SkinFeature)) expect(skinHasFeature(skin, feature)).toBe(false)
    }
  })

  it('gives the Ledger its ink filters, wax seals and sounds', () => {
    expect(skinHasFeature(SkinId.Ledger, SkinFeature.InkFilters)).toBe(true)
    expect(skinHasFeature(SkinId.Ledger, SkinFeature.WaxSealCompletion)).toBe(true)
    expect(skinHasFeature(SkinId.Ledger, SkinFeature.Sounds)).toBe(true)
  })

  it('never enables wax seals without the ink filters they are drawn with', () => {
    for (const skin of Object.values(SkinId)) {
      if (skinHasFeature(skin, SkinFeature.WaxSealCompletion)) {
        expect(skinHasFeature(skin, SkinFeature.InkFilters)).toBe(true)
      }
    }
  })
})

describe('LEDGER_LEXICON', () => {
  it('speaks the quest-journal language', () => {
    expect(LEDGER_LEXICON.views[ViewType.Tasks]).toBe('Quest Log')
    expect(LEDGER_LEXICON.views[ViewType.Endeavors]).toBe('Campaigns')
  })

  it('keeps view names unique so navigation stays unambiguous', () => {
    for (const lexicon of [DEFAULT_LEXICON, LEDGER_LEXICON]) {
      const names = Object.values(lexicon.views)
      expect(new Set(names).size).toBe(names.length)
    }
  })
})
