export class SoundBoard {
  private ctx: AudioContext | null = null
  muted = false

  private context(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gainValue: number,
    slideTo?: number,
  ): void {
    if (this.muted) return
    const ctx = this.context()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(frequency, ctx.currentTime)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration)
    gain.gain.setValueAtTime(gainValue, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + duration)
  }

  private noise(duration: number, gainValue: number, filterFreq: number): void {
    if (this.muted) return
    const ctx = this.context()
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = filterFreq
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(gainValue, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    src.start()
  }

  golfThwack(): void {
    this.noise(0.09, 0.55, 1800)
    this.tone(180, 0.12, 'square', 0.18, 70)
  }

  batCrack(): void {
    this.noise(0.07, 0.7, 2400)
    this.tone(420, 0.08, 'sawtooth', 0.16, 140)
  }

  lockChime(): void {
    this.tone(880, 0.12, 'sine', 0.12)
    this.tone(1320, 0.18, 'sine', 0.08)
  }

  bounce(): void {
    this.noise(0.08, 0.28, 700)
    this.tone(140, 0.1, 'sine', 0.1, 70)
  }

  homeRun(): void {
    this.tone(220, 0.5, 'sawtooth', 0.12, 440)
    this.tone(330, 0.55, 'square', 0.08, 660)
    this.noise(0.8, 0.22, 600)
  }
}

export const sounds = new SoundBoard()
