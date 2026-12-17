import { punch } from './sound'
import type { setupSpeech } from './speech'

export function setupMascot(reduced: boolean, speech: ReturnType<typeof setupSpeech>, reactions: {
  onInstallReturn: () => void
  onRepeatPokes: () => void
}) {
  const home = document.querySelector<HTMLButtonElement>('#mascot')!
  const caption = home.closest<HTMLElement>('.companion')!
  const initialHome = caption.parentElement!
  const install = document.querySelector<HTMLElement>('.install')!
  const eyes = home.querySelector('#pupils')!
  const editor = document.querySelector<HTMLElement>('#editor')!
  const remark = editor.querySelector<HTMLElement>('.bubble')!
  const punchline = remark.textContent!
  const tool = editor.querySelector<SVGSVGElement>('.tool')!
  const logo = document.querySelector<HTMLImageElement>('#wordmark')!
  const note = document.querySelector<SVGSVGElement>('#graffiti')!
  const ink = note.querySelector('path')!
  const desktop = matchMedia('(min-width: 901px)')
  const ready = () => desktop.matches && home.closest('.finished') && editor.hidden
  logo.after(note)

  function moveToInstall() {
    if (caption.parentElement !== initialHome) return
    const from = caption.getBoundingClientRect()
    caption.classList.add('finished')
    install.after(caption)
    const to = caption.getBoundingClientRect()
    if (!reduced && editor.hidden) {
      caption.animate([
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` },
        { transform: 'none' },
      ], { duration: 700, easing: 'cubic-bezier(.3, 0, .2, 1)' })
    }
  }

  function returnToDemo() {
    if (caption.parentElement === initialHome) return
    caption.getAnimations().forEach(animation => animation.cancel())
    caption.classList.remove('finished')
    initialHome.append(caption)
  }

  let pokes: number[] = []
  let hasDodged = false
  let frame = 0
  function relax() {
    const dodged = home.classList.contains('dodging')
    home.classList.remove('looking', 'dodging')
    if (dodged && editor.hidden) speech.resume()
  }
  function reset() {
    const wasAway = !editor.hidden
    cancelAnimationFrame(frame)
    pokes = []
    relax()
    caption.classList.remove('away')
    editor.hidden = true
    editor.className = ''
    tool.style.transform = ''
    note.classList.remove('visible')
    logo.style.clipPath = ''
    note.style.clipPath = ''
    if (wasAway) speech.resume()
  }
  desktop.addEventListener('change', reset)
  home.onpointerleave = relax
  home.onblur = relax
  document.addEventListener('pointermove', event => {
    if (!ready() || event.pointerType !== 'mouse') return
    const box = home.getBoundingClientRect()
    const x = event.clientX - box.left - box.width / 2
    const y = event.clientY - box.top - box.height / 2
    const distance = Math.hypot(x, y)
    home.classList.toggle('looking', distance < 145)
    if (distance < 145) {
      const scale = 2 / Math.max(distance, 16)
      eyes.setAttribute('transform', `translate(${Math.round(x * scale)} ${Math.round(y * scale)})`)
    }
  })

  home.onclick = () => {
    punch()
    if (!ready()) return
    if (!hasDodged) {
      speech.leave()
      home.classList.add('dodging')
      hasDodged = true
    }
    const now = performance.now()
    pokes = pokes.filter(t => now - t < 1500)
    pokes.push(now)
    if (pokes.length < 4) return
    pokes = []
    if (note.classList.contains('visible')) reactions.onRepeatPokes()
    else prank()
  }

  // Work in document coordinates so the trip stays attached to the page while scrolling.
  function position(element: Element) {
    const rect = element.getBoundingClientRect()
    return { x: rect.left + scrollX, y: rect.top + scrollY }
  }
  function place(x: number, y: number) {
    editor.style.transform = `translate(${x}px, ${y}px)`
  }
  function tween(ms: number, draw: (progress: number) => void) {
    return new Promise<void>(resolve => {
      const start = performance.now()
      function tick(now: number) {
        const t = Math.min(1, Math.max(0, (now - start) / ms))
        draw(t)
        if (t === 1) resolve()
        else frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })
  }
  function fly(x: number, y: number, ms: number) {
    const from = position(editor)
    if (reduced) return place(x, y)
    return tween(ms, t => {
      const ease = (1 - Math.cos(Math.PI * t)) / 2
      place(from.x + (x - from.x) * ease, from.y + (y - from.y) * ease - 36 * Math.sin(Math.PI * t))
    })
  }

  async function prank() {
    const startedAtInstall = caption.parentElement !== initialHome
    const origin = position(home.querySelector('svg')!)
    const mark = position(logo)
    const brand = position(document.querySelector('.brand')!)
    const previousScroll = scrollY
    speech.leave()
    caption.classList.add('away')
    editor.hidden = false
    place(origin.x, origin.y)
    if (scrollY > mark.y - 20) window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
    await fly(mark.x - 58, mark.y + 16, 850)
    editor.className = 'erasing'
    await tween(reduced ? 1 : 1050, t => {
      const x = t * logo.width
      place(mark.x - 58 + x, mark.y + 16 + Math.sin(t * Math.PI * 12) * 8)
      logo.style.clipPath = `inset(0 0 0 ${x}px)`
    })
    editor.className = ''
    await fly(mark.x - 58, mark.y + 20, 360)
    editor.className = 'writing'
    const length = ink.getTotalLength()
    note.style.clipPath = 'inset(0 100% 0 0)'
    note.classList.add('visible')
    const matrix = ink.getScreenCTM()!
    const start = position(editor)
    const endX = ink.getPointAtLength(length).matrixTransform(matrix).x + scrollX - 59
    let written = 0
    await tween(reduced ? 1 : 2500, t => {
      // Glide steadily across the phrase; only the pen follows individual strokes.
      const progress = t - Math.sin(2 * Math.PI * t) / (4 * Math.PI)
      const x = start.x + (endX - start.x) * progress
      const tip = ink.getPointAtLength(progress * length)
      const point = tip.matrixTransform(matrix)
      // Each pen lift begins a new SVG subpath. Keep earlier letters visible on backstrokes.
      written = Math.max(written, tip.x + 1)
      note.style.clipPath = `inset(0 ${100 * (1 - written / note.viewBox.baseVal.width)}% 0 0)`
      place(x, start.y)
      tool.style.transform = `translate(${point.x + scrollX - 59 - x}px, ${point.y + scrollY - start.y + 6}px)`
    })
    note.style.clipPath = ''
    tool.style.transform = ''
    editor.className = ''
    await fly(brand.x, mark.y + 112, 540)
    editor.className = 'talking'
    speech.speak([remark, punchline])
    await tween(1650, () => {})
    editor.classList.add('smiling')
    await tween(2100, () => {})
    editor.classList.remove('talking')
    if (previousScroll && scrollY === 0) window.scrollTo({ top: previousScroll, behavior: reduced ? 'instant' : 'smooth' })
    const destination = position(home)
    await fly(destination.x + 7, destination.y + 6, 900)
    relax()
    editor.hidden = true
    caption.classList.remove('away')
    if (startedAtInstall) reactions.onInstallReturn()
    speech.resume()
  }
  return { reset, moveToInstall, returnToDemo }
}
