import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  CUE_COOLDOWN_SEC,
  MASTER_GAIN,
  SOUND_RECIPES,
  SkinSound,
  SkinSoundPlayer,
  SoundLayerKind,
  recipeDurationSec,
  shouldPlayCue,
} from '../skin-sounds'

/** Minimal Web Audio stand-in: records started sources so scheduling can be asserted. */
function installFakeAudioContext(): { started: string[]; clock: { now: number } } {
  const started: string[] = []
  const clock = { now: 0 }
  const param = (): object => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const node = (kind: string): object => ({
    kind,
    gain: param(),
    frequency: param(),
    Q: param(),
    type: '',
    buffer: null,
    connect: vi.fn(),
    start: vi.fn(() => started.push(kind)),
    stop: vi.fn(),
  })
  class FakeAudioContext {
    state = 'running'
    sampleRate = 8000
    destination = node('destination')
    get currentTime(): number { return clock.now }
    resume = vi.fn()
    createGain = (): object => node('gain')
    createBiquadFilter = (): object => node('filter')
    createOscillator = (): object => node('tone')
    createBufferSource = (): object => node('noise')
    createBuffer = (_channels: number, length: number): object => ({ getChannelData: () => new Float32Array(length) })
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)
  return { started, clock }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sound recipes', () => {
  it('defines at least one layer for every sound', () => {
    for (const sound of Object.values(SkinSound)) expect(SOUND_RECIPES[sound].length).toBeGreaterThan(0)
  })

  it('keeps every layer well-formed and quiet (UI feedback, never startling)', () => {
    expect(MASTER_GAIN).toBeLessThanOrEqual(0.3)
    for (const layers of Object.values(SOUND_RECIPES)) {
      for (const layer of layers) {
        expect(layer.peakGain).toBeGreaterThan(0)
        expect(layer.peakGain).toBeLessThanOrEqual(1)
        expect(layer.attackSec).toBeGreaterThan(0)
        expect(layer.attackSec).toBeLessThan(layer.durationSec)
        // exponential ramps need strictly positive endpoints
        expect(layer.startHz).toBeGreaterThan(0)
        expect(layer.endHz).toBeGreaterThan(0)
      }
    }
  })

  it('keeps cues short enough to never trail behind the interaction', () => {
    for (const layers of Object.values(SOUND_RECIPES)) expect(recipeDurationSec(layers)).toBeLessThan(0.5)
  })

  it('measures a recipe by its latest-ending layer', () => {
    expect(recipeDurationSec([
      { kind: SoundLayerKind.Tone, wave: 'sine', startHz: 100, endHz: 50, offsetSec: 0, attackSec: 0.01, durationSec: 0.1, peakGain: 0.5 },
      { kind: SoundLayerKind.Tone, wave: 'sine', startHz: 100, endHz: 50, offsetSec: 0.2, attackSec: 0.01, durationSec: 0.05, peakGain: 0.5 },
    ])).toBeCloseTo(0.25)
    expect(recipeDurationSec([])).toBe(0)
  })
})

describe('shouldPlayCue', () => {
  it('plays a cue that has never played', () => {
    expect(shouldPlayCue(undefined, 0)).toBe(true)
  })

  it('collapses a repeat inside the cooldown and allows one after it', () => {
    expect(shouldPlayCue(1, 1 + CUE_COOLDOWN_SEC / 2)).toBe(false)
    expect(shouldPlayCue(1, 1 + CUE_COOLDOWN_SEC)).toBe(true)
  })
})

describe('SkinSoundPlayer', () => {
  it('is a silent no-op where Web Audio does not exist', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(() => new SkinSoundPlayer().play(SkinSound.WaxStamp)).not.toThrow()
  })

  it('starts one source per recipe layer', () => {
    const { started } = installFakeAudioContext()
    new SkinSoundPlayer().play(SkinSound.WaxStamp)
    expect(started).toEqual(SOUND_RECIPES[SkinSound.WaxStamp].map((layer) => layer.kind))
  })

  it('dedupes the same cue fired twice at once, but not different cues', () => {
    const { started, clock } = installFakeAudioContext()
    const player = new SkinSoundPlayer()
    player.play(SkinSound.WaxStamp)
    player.play(SkinSound.WaxStamp)
    player.play(SkinSound.PageTurn)
    const expected = SOUND_RECIPES[SkinSound.WaxStamp].length + SOUND_RECIPES[SkinSound.PageTurn].length
    expect(started).toHaveLength(expected)

    clock.now = CUE_COOLDOWN_SEC
    player.play(SkinSound.WaxStamp)
    expect(started).toHaveLength(expected + SOUND_RECIPES[SkinSound.WaxStamp].length)
  })
})
