import { playSound, typingLookahead } from './sound'

export function setupTyping(startAt: number, questions: string[], afterFold: number) {
  const overlay = document.querySelector<HTMLElement>('.keystrokes')!
  const typed = document.querySelector<HTMLElement>('#typed')!
  let next = 0
  const strokes: { at: number, key: string, first: boolean }[] = []
  const sent: number[] = []

  // Sent: a rising band of air followed by a small pitched pop.
  function send(deadline: number) {
    let seed = 1473, hi = 0, lo = 0
    const tau = 2 * Math.PI
    return playSound(.32, (t, rate) => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const noise = seed / 2147483648 - 1
      const f = 800 + 3700 * t / .32
      hi += (noise - hi) * (1 - Math.exp(-tau * f / rate))
      lo += (hi - lo) * (1 - Math.exp(-tau * .45 * f / rate))
      const air = (hi - lo) * Math.sqrt(1200 / f)
      const sweep = t < .18 ? .2 * air * Math.sin(Math.PI * t / .18) ** 2 : 0
      const x = Math.max(0, t - .126)
      const pop = Math.sin(tau * (735 * x - 7 * (1 - Math.exp(-45 * x)))) * Math.min(1, x / .006) * Math.exp(-30 * x)
      return (sweep + .077 * pop) * Math.min(1, (.32 - t) / .015)
    }, deadline - 90) // The sweep peaks 90ms into the sound.
  }

  function click(deadline: number) {
    // A short noisy attack, a resonant key bed and a softer release.
    const pitch = 370 + Math.random() * 65
    const release = .046 + Math.random() * .018
    return playSound(.12, t => {
      const noise = Math.random() * 2 - 1
      const thock = Math.sin(2 * Math.PI * pitch * t) * Math.exp(-100 * t)
      const tap = noise * (Math.exp(-320 * t) + (t > release ? .35 * Math.exp(-350 * (t - release)) : 0))
      return (tap + .55 * thock) * .14
    }, deadline)
  }

  let scheduled = 0
  const pending = new Map<number, AudioBufferSourceNode>()
  function cancelPending() {
    for (const source of pending.values()) source.stop()
    pending.clear()
    scheduled = next
  }
  document.addEventListener('visibilitychange', cancelPending)

  function reset() {
    next = 0
    cancelPending()
    typed.textContent = ''
    overlay.classList.remove('visible')
    overlay.replaceChildren()
    strokes.length = sent.length = 0
    let at = startAt
    for (const [index, text] of ['/sweep', ...questions].entries()) {
      if (index) at += index === 1 ? afterFold : 2400
      Array.from(text).forEach((key, i) => {
        const gap = index === 0 ? [0, 375, 255, 305, 190, 270][i] : key === ' ' ? 220 : 150
        if (i) at += gap * (.8 + Math.random() * .4)
        strokes.push({ at, key, first: i === 0 })
      })
      at += index === 0 ? 1700 : 210
      strokes.push({ at, key: '↵', first: false })
      sent.push(at)
    }
  }

  function render(time: number, seeking = false, now = performance.now()) {
    // Restore the keys still on screen without playing every skipped click.
    if (seeking && time >= sent.at(-1)! + 520) next = strokes.length
    if (seeking) {
      scheduled = next
      while (scheduled < strokes.length && strokes[scheduled].at < time) scheduled++
    }
    // Schedule on the audio thread before the frame that paints each key.
    while (scheduled < strokes.length && strokes[scheduled].at - time <= 700) {
      const { at, key } = strokes[scheduled]
      // Allow one frame for the next paint. Keep the queue short on fast outputs.
      const deadline = now + at - time + 16
      if (deadline - performance.now() > typingLookahead() + (key === '↵' ? 90 : 0)) break
      const source = key === '↵' ? send(deadline) : click(deadline)
      if (source) pending.set(scheduled, source)
      scheduled++
    }
    while (next < strokes.length && time >= strokes[next].at) {
      pending.delete(next)
      const { key, first } = strokes[next++]
      if (first) overlay.replaceChildren()
      const enter = key === '↵'
      const cap = document.createElement('kbd')
      cap.textContent = key === ' ' ? '␣' : key
      if (enter) cap.className = 'return'
      overlay.append(cap)
      if (overlay.childElementCount > 7) overlay.firstElementChild!.remove()
      overlay.classList.add('visible')
      typed.textContent = enter ? '' : typed.textContent + key
    }
    const last = strokes[next - 1]
    if (last?.key === '↵' && time >= last.at + 520) overlay.classList.remove('visible')
  }

  reset()
  return { render, reset, sent, cancelPending }
}
