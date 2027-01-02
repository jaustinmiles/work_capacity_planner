/**
 * Skin sound effects — synthesized with the Web Audio API, so there are no audio assets to
 * source, license or bundle. Each sound is a RECIPE (pure data: layers of filtered noise and
 * pitch-swept tones); `SkinSoundPlayer` is the only code that touches an AudioContext.
 *
 * Gating lives in `useSkinSound` (skin has `SkinFeature.Sounds` AND the user turned sound on —
 * off by default; unexpected sound is jarring, especially for the ADHD audience).
 */

export enum SkinSound {
  /** Switching views — a short paper rustle, like turning a page. */
  PageTurn = 'pageTurn',
  /** Completing a quest — a soft, low wax-seal thunk. */
  WaxStamp = 'waxStamp',
}

export enum SoundLayerKind {
  /** Band-limited white noise: paper, friction, impacts. */
  Noise = 'noise',
  /** An oscillator whose pitch glides from `startHz` to `endHz`: bodies, thumps. */
  Tone = 'tone',
}

interface SoundLayerBase {
  /** Seconds after the cue fires that this layer starts. */
  offsetSec: number
  /** Seconds to rise to `peakGain`. */
  attackSec: number
  /** Total layer length in seconds (attack + exponential decay). */
  durationSec: number
  /** Peak linear gain, 0–1, before the master gain. */
  peakGain: number
}

export interface NoiseLayer extends SoundLayerBase {
  kind: SoundLayerKind.Noise
  filter: BiquadFilterType
  /** Filter center/cutoff at the start and end of the layer (a sweep gives motion). */
  startHz: number
  endHz: number
  q: number
}

export interface ToneLayer extends SoundLayerBase {
  kind: SoundLayerKind.Tone
  wave: OscillatorType
  startHz: number
  endHz: number
}

export type SoundLayer = NoiseLayer | ToneLayer

export const SOUND_RECIPES: Record<SkinSound, SoundLayer[]> = {
  [SkinSound.PageTurn]: [
    // The sweep of the page: mid-high noise whose band rises as the page lifts.
    { kind: SoundLayerKind.Noise, filter: 'bandpass', startHz: 1400, endHz: 3600, q: 0.9, offsetSec: 0, attackSec: 0.05, durationSec: 0.26, peakGain: 0.5 },
    // The flick as it lands: a brief, brighter tick.
    { kind: SoundLayerKind.Noise, filter: 'highpass', startHz: 4200, endHz: 5200, q: 0.7, offsetSec: 0.17, attackSec: 0.005, durationSec: 0.07, peakGain: 0.25 },
  ],
  [SkinSound.WaxStamp]: [
    // The body: a low sine dropping in pitch — weight without a click.
    { kind: SoundLayerKind.Tone, wave: 'sine', startHz: 150, endHz: 55, offsetSec: 0, attackSec: 0.004, durationSec: 0.22, peakGain: 0.8 },
    // The press: muffled noise for the seal meeting paper.
    { kind: SoundLayerKind.Noise, filter: 'lowpass', startHz: 900, endHz: 300, q: 0.8, offsetSec: 0, attackSec: 0.003, durationSec: 0.09, peakGain: 0.45 },
  ],
}

/** Everything is quiet UI feedback — never louder than this, whatever the recipe says. */
export const MASTER_GAIN = 0.22
/** Two identical cues closer than this collapse into one (e.g. a task shown in two lists). */
export const CUE_COOLDOWN_SEC = 0.08
/** Exponential ramps can't reach 0; ramp to this instead. */
const SILENCE_GAIN = 0.0001
const NOISE_BUFFER_SEC = 1

/** Pure: whether a cue last played at `lastPlayedSec` may play again at `nowSec`. */
export function shouldPlayCue(lastPlayedSec: number | undefined, nowSec: number): boolean {
  return lastPlayedSec === undefined || nowSec - lastPlayedSec >= CUE_COOLDOWN_SEC
}

/** Pure: total length of a recipe in seconds (latest layer end). */
export function recipeDurationSec(layers: SoundLayer[]): number {
  return layers.reduce((max, layer) => Math.max(max, layer.offsetSec + layer.durationSec), 0)
}

export class SkinSoundPlayer {
  private context: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private readonly lastPlayed = new Map<SkinSound, number>()

  /** Plays a cue. A silent no-op where Web Audio is unavailable (tests, locked-down browsers). */
  play(sound: SkinSound): void {
    const context = this.getContext()
    if (!context) return
    if (context.state === 'suspended') void context.resume()

    const now = context.currentTime
    if (!shouldPlayCue(this.lastPlayed.get(sound), now)) return
    this.lastPlayed.set(sound, now)

    const master = context.createGain()
    master.gain.value = MASTER_GAIN
    master.connect(context.destination)
    for (const layer of SOUND_RECIPES[sound]) {
      this.scheduleLayer(context, master, layer, now + layer.offsetSec)
    }
  }

  private getContext(): AudioContext | null {
    if (this.context) return this.context
    if (typeof AudioContext === 'undefined') return null
    this.context = new AudioContext()
    return this.context
  }

  private scheduleLayer(context: AudioContext, output: AudioNode, layer: SoundLayer, start: number): void {
    const end = start + layer.durationSec
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(SILENCE_GAIN, start)
    envelope.gain.exponentialRampToValueAtTime(layer.peakGain, start + layer.attackSec)
    envelope.gain.exponentialRampToValueAtTime(SILENCE_GAIN, end)
    envelope.connect(output)

    const source = layer.kind === SoundLayerKind.Noise
      ? this.createNoiseSource(context, envelope, layer, start, end)
      : this.createToneSource(context, envelope, layer, start, end)
    source.start(start)
    source.stop(end)
  }

  private createNoiseSource(context: AudioContext, output: AudioNode, layer: NoiseLayer, start: number, end: number): AudioScheduledSourceNode {
    const filter = context.createBiquadFilter()
    filter.type = layer.filter
    filter.Q.value = layer.q
    filter.frequency.setValueAtTime(layer.startHz, start)
    filter.frequency.exponentialRampToValueAtTime(layer.endHz, end)
    filter.connect(output)

    const source = context.createBufferSource()
    source.buffer = this.getNoiseBuffer(context)
    source.connect(filter)
    return source
  }

  private createToneSource(context: AudioContext, output: AudioNode, layer: ToneLayer, start: number, end: number): AudioScheduledSourceNode {
    const oscillator = context.createOscillator()
    oscillator.type = layer.wave
    oscillator.frequency.setValueAtTime(layer.startHz, start)
    oscillator.frequency.exponentialRampToValueAtTime(layer.endHz, end)
    oscillator.connect(output)
    return oscillator
  }

  private getNoiseBuffer(context: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer
    const length = Math.floor(context.sampleRate * NOISE_BUFFER_SEC)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1
    this.noiseBuffer = buffer
    return buffer
  }
}

/** The app's one player (one AudioContext per page — browsers limit how many you may open). */
export const skinSoundPlayer = new SkinSoundPlayer()
