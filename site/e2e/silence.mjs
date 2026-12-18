// Keep the real audio clock, source scheduling and mute controls under test.
// Only the final output to the speakers is silent.
export function silenceAudio() {
  if (!window.AudioContext) return
  window.AudioContext = class extends AudioContext {
    constructor(...args) {
      super(...args)
      const output = this.createGain()
      output.gain.value = 0
      output.connect(this.destination)
      Object.defineProperty(this, 'destination', { value: output })
    }
  }
}
