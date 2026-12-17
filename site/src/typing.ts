import { playSound } from './sound'

export function setupTyping(startAt: number, questions: string[], afterFold: number) {
  const overlay = document.querySelector<HTMLElement>('.keystrokes')!
  const typed = document.querySelector<HTMLElement>('#typed')!
  let next = 0
  const strokes: { at: number, key: string, first: boolean }[] = []
  const sent: number[] = []

  function pluck(hz: number, t: number) {
    if (t < 0) return 0
    return Math.sin(2 * Math.PI * hz * t) * Math.min(1, t / .003) * Math.exp(-32 * t)
  }

  function click(enter: boolean) {
    // A short noisy attack, a resonant key bed and a softer release.
    const pitch = (enter ? 235 : 370) + Math.random() * 65
    const release = .046 + Math.random() * .018
    playSound(enter ? .28 : .12, t => {
      const noise = Math.random() * 2 - 1
      const thock = Math.sin(2 * Math.PI * pitch * t) * Math.exp(-100 * t)
      const tap = noise * (Math.exp(-320 * t) + (t > release ? .35 * Math.exp(-350 * (t - release)) : 0))
      const key = (tap + .55 * thock) * (enter ? .2 : .14)
      // Return keeps the mechanical attack, then rings up a fifth (D5 → A5).
      return enter ? key + .065 * pluck(587.33, t - .01) + .055 * pluck(880, t - .085) : key
    })
  }

  function reset() {
    next = 0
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

  function render(time: number, seeking = false) {
    // Restore the keys still on screen without playing every skipped click.
    if (seeking && time >= sent.at(-1)! + 520) next = strokes.length
    while (next < strokes.length && time >= strokes[next].at) {
      const { key, first, at } = strokes[next++]
      if (first) overlay.replaceChildren()
      const enter = key === '↵'
      const cap = document.createElement('kbd')
      cap.textContent = key === ' ' ? '␣' : key
      if (enter) cap.className = 'return'
      overlay.append(cap)
      if (overlay.childElementCount > 7) overlay.firstElementChild!.remove()
      overlay.classList.add('visible')
      typed.textContent = enter ? '' : typed.textContent + key
      if (!seeking || at === time) click(enter)
    }
    const last = strokes[next - 1]
    if (last?.key === '↵' && time >= last.at + 520) overlay.classList.remove('visible')
  }

  reset()
  return { render, reset, sent }
}
