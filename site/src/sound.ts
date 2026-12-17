let context: AudioContext | undefined
let muted = false
let idleTimer: number
const active = new Set<AudioBufferSourceNode>()

function suspend() {
  clearTimeout(idleTimer)
  // Never replay the tail of a sound when the tab becomes active again.
  for (const source of active) {
    source.stop()
    source.disconnect()
  }
  active.clear()
  if (context && context.state !== 'closed') void context.suspend().catch(() => {})
}

function armIdleTimer() {
  clearTimeout(idleTimer)
  idleTimer = window.setTimeout(suspend, 10_000)
}

export function setupSound(cancelPending: () => void) {
  const buttons = document.querySelectorAll<HTMLButtonElement>('.sound')
  function update() {
    for (const button of buttons) {
      button.classList.toggle('audible', !muted)
      button.title = muted ? 'Unmute demo' : 'Mute demo'
      button.setAttribute('aria-label', button.title)
    }
  }
  function toggle() {
    muted = !muted
    cancelPending()
    if (muted) suspend()
    else enableSound()
    update()
  }
  for (const button of buttons) {
    button.hidden = !window.AudioContext
    button.onclick = toggle
  }
}

export function enableSound() {
  if (muted || document.hidden || !window.AudioContext) return
  if (!context) {
    context = new AudioContext({ latencyHint: 'interactive' })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspend()
    })
  }
  if (context.state !== 'running') void context.resume().catch(() => {})
  armIdleTimer()
}

// Convert the demo's visual deadline to the audio clock, including device buffering.
function outputDelay(audio: AudioContext) {
  // WebKit timestamps can track the render quantum even with buffered output.
  if (audio.outputLatency > 0) return (audio.baseLatency || 0) + audio.outputLatency
  const stamp = audio.getOutputTimestamp?.()
  if (stamp?.performanceTime && stamp.contextTime) {
    const elapsed = (performance.now() - stamp.performanceTime) / 1000
    const delay = audio.currentTime - stamp.contextTime - elapsed
    if (delay > -.01 && delay < .5) return Math.max(0, delay)
  }
  return (audio.baseLatency || 0) + .025
}

export function typingLookahead() {
  return 100 + (context ? Math.min(500, 1000 * outputDelay(context)) : 0)
}

// For unscripted sounds we can't start early. Paint just before audible onset.
export function visualDelay(source: AudioBufferSourceNode | undefined, attack = 0) {
  if (!source || !context) return 0
  return Math.max(0, Math.min(500, outputDelay(context) * 1000) + attack - 16)
}

export function playSound(seconds: number, sample: (t: number, rate: number) => number, deadline?: number) {
  if (muted || document.hidden) return
  if (!context && !navigator.userActivation?.isActive) return
  enableSound()
  if (!context) return
  // If Safari requires another gesture, don't queue a whole speech for later.
  if (context.state !== 'running' && !navigator.userActivation?.isActive) return
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * seconds), rate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = sample(i / rate, rate)
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  active.add(source)
  source.onended = () => {
    source.disconnect()
    active.delete(source)
    if (!active.size && !muted && !document.hidden) armIdleTimer()
  }
  const lead = deadline === undefined ? 0 : (deadline - performance.now()) / 1000 - outputDelay(context)
  source.start(context.currentTime + Math.max(0, lead))
  return source
}

type Note = { pitch: number, bend: number, duration: number, gain: number }

export function chirp({ pitch, bend, duration, gain }: Note) {
  // Narrow both the intervals and the glides around the voice's center (B4).
  const hz = (semitones: number) => 440 * 2 ** ((2 + (semitones - 2) * .8) / 12)
  const start = hz(pitch)
  const end = hz(pitch + bend)
  return playSound(duration / 1000, t => {
    const u = t * 1000 / duration
    const phase = 2 * Math.PI * t * (start + (end - start) * u / 2)
    const vowel = Math.sin(phase) + .3 * Math.sin(2 * phase) + .12 * Math.sin(3 * phase)
    return gain * vowel * Math.sin(Math.PI * u) ** 2
  })
}

export function copyChime() {
  if (!context || muted) return
  function bell(t: number, hz: number) {
    if (t < 0) return 0
    return .085 * Math.sin(2 * Math.PI * hz * t) * Math.min(1, t / .006) * Math.exp(-19 * t)
  }
  playSound(.4, t => bell(t, 659) + bell(t - .09, 988))
}

export function miss() {
  // A glove cutting through air: a quick rush with a falling pitch, no impact.
  let low = 0, high = 0
  playSound(.23, (t, rate) => {
    const u = t / .23
    const cutoff = 2 * Math.PI * (2800 - 2250 * u) / rate
    high += (Math.random() * 2 - 1 - high) * (1 - Math.exp(-cutoff))
    low += (high - low) * (1 - Math.exp(-.4 * cutoff))
    const whistle = Math.sin(2 * Math.PI * t * (640 - 230 * u))
    return (.32 * (high - low) + .025 * whistle) * Math.sin(Math.PI * u) ** 2
  })
}

let hit = 0
export function punch() {
  const pitch = [82, 76, 88][hit++ % 3]
  return playSound(.26, t => {
    // A padded impact: round off the attack and damp the upper tones first.
    const phase = 2 * Math.PI * (pitch * t + 1.1 * (1 - Math.exp(-56 * t)))
    const body = Math.sin(phase) + .42 * Math.sin(2.15 * phase) * Math.exp(-24 * t)
    return .42 * body * (1 - Math.exp(-420 * t)) * Math.exp(-22 * t)
  })
}
