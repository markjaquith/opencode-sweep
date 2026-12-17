let context: AudioContext | undefined
let muted = false

export function setupSound(button: HTMLElement) {
  if (!window.AudioContext) {
    button.hidden = true
    return
  }
  function update() {
    button.classList.toggle('audible', !muted)
    button.title = muted ? 'Unmute demo' : 'Mute demo'
    button.setAttribute('aria-label', button.title)
  }
  update()
  button.onclick = () => {
    muted = !muted
    if (!muted) enableSound()
    update()
  }
}

export function enableSound() {
  if (muted || !window.AudioContext) return
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}

export function playSound(seconds: number, sample: (t: number) => number) {
  if (!context && navigator.userActivation?.isActive) enableSound()
  if (muted || !context || document.hidden) return
  if (context.state !== 'running' && !navigator.userActivation?.isActive) return
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * seconds), rate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = sample(i / rate)
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  source.start()
}

type Note = { pitch: number, bend: number, duration: number, gain: number }

export function chirp({ pitch, bend, duration, gain }: Note) {
  // Narrow both the intervals and the glides around the voice's center (B4).
  const hz = (semitones: number) => 440 * 2 ** ((2 + (semitones - 2) * .8) / 12)
  const start = hz(pitch)
  const end = hz(pitch + bend)
  playSound(duration / 1000, t => {
    const u = t * 1000 / duration
    const phase = 2 * Math.PI * t * (start + (end - start) * u / 2)
    const vowel = Math.sin(phase) + .3 * Math.sin(2 * phase) + .12 * Math.sin(3 * phase)
    return gain * vowel * Math.sin(Math.PI * u) ** 2
  })
}

export function copyChime() {
  if (context?.state !== 'running') return
  function bell(t: number, hz: number) {
    if (t < 0) return 0
    return .085 * Math.sin(2 * Math.PI * hz * t) * Math.min(1, t / .006) * Math.exp(-19 * t)
  }
  playSound(.4, t => bell(t, 659) + bell(t - .09, 988))
}

let hit = 0
export function punch() {
  const pitch = [82, 76, 88][hit++ % 3]
  playSound(.26, t => {
    // A padded impact: round off the attack and damp the upper tones first.
    const phase = 2 * Math.PI * (pitch * t + 1.1 * (1 - Math.exp(-56 * t)))
    const body = Math.sin(phase) + .42 * Math.sin(2.15 * phase) * Math.exp(-24 * t)
    return .42 * body * (1 - Math.exp(-420 * t)) * Math.exp(-22 * t)
  })
}
