export class VehicleAudio {
  private context: AudioContext | null = null
  private engineOscillator: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private hydraulicOscillator: OscillatorNode | null = null
  private hydraulicGain: GainNode | null = null
  private scrapingGain: GainNode | null = null

  enable(): void {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume()
      return
    }

    const context = new AudioContext()
    const master = context.createGain()
    master.gain.value = 0.12
    master.connect(context.destination)

    const engineFilter = context.createBiquadFilter()
    engineFilter.type = 'lowpass'
    engineFilter.frequency.value = 220
    this.engineOscillator = context.createOscillator()
    this.engineOscillator.type = 'sawtooth'
    this.engineGain = context.createGain()
    this.engineGain.gain.value = 0.014
    this.engineOscillator.connect(engineFilter)
    engineFilter.connect(this.engineGain)
    this.engineGain.connect(master)
    this.engineOscillator.start()

    const hydraulicFilter = context.createBiquadFilter()
    hydraulicFilter.type = 'lowpass'
    hydraulicFilter.frequency.value = 480
    this.hydraulicOscillator = context.createOscillator()
    this.hydraulicOscillator.type = 'triangle'
    this.hydraulicOscillator.frequency.value = 125
    this.hydraulicGain = context.createGain()
    this.hydraulicGain.gain.value = 0
    this.hydraulicOscillator.connect(hydraulicFilter)
    hydraulicFilter.connect(this.hydraulicGain)
    this.hydraulicGain.connect(master)
    this.hydraulicOscillator.start()

    const noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const noiseSamples = noiseBuffer.getChannelData(0)
    for (let index = 0; index < noiseSamples.length; index += 1) {
      noiseSamples[index] = Math.random() * 2 - 1
    }
    const noise = context.createBufferSource()
    noise.buffer = noiseBuffer
    noise.loop = true
    const scrapeFilter = context.createBiquadFilter()
    scrapeFilter.type = 'lowpass'
    scrapeFilter.frequency.value = 640
    this.scrapingGain = context.createGain()
    this.scrapingGain.gain.value = 0
    noise.connect(scrapeFilter)
    scrapeFilter.connect(this.scrapingGain)
    this.scrapingGain.connect(master)
    noise.start()

    this.context = context
    void context.resume()
  }

  update(speed: number, hydraulicsMoving: boolean, scraping: boolean): void {
    if (!this.context || !this.engineOscillator || !this.engineGain ||
      !this.hydraulicOscillator || !this.hydraulicGain || !this.scrapingGain) return

    const now = this.context.currentTime
    this.engineOscillator.frequency.setTargetAtTime(42 + Math.abs(speed) * 8, now, 0.08)
    this.engineGain.gain.setTargetAtTime(0.014 + Math.min(Math.abs(speed) * 0.0015, 0.025), now, 0.1)
    this.hydraulicGain.gain.setTargetAtTime(hydraulicsMoving ? 0.012 : 0, now, 0.04)
    this.scrapingGain.gain.setTargetAtTime(scraping ? 0.025 : 0, now, 0.06)
  }
}
