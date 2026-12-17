import { miss, punch, visualDelay } from './sound'
import type { setupSpeech } from './speech'

export function setupBristol(reduced: boolean, speech: ReturnType<typeof setupSpeech>, reactions: {
  onInstallReturn: () => void
  onRepeatPokes: () => void
}) {
  const home = document.querySelector<HTMLButtonElement>('#bristol')!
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
  type Activity = 'idle' | 'looking' | 'dodging' | 'flying' | 'erasing' | 'writing' | 'talking' | 'smiling' | 'returning'
  let activity: Activity = 'idle'
  let bullies = false
  function act(next: Activity) {
    activity = next
    caption.dataset.activity = next
    home.classList.toggle('looking', next === 'looking')
    home.classList.toggle('dodging', next === 'dodging')
    if (next !== 'dodging') home.classList.remove('dodge-right')
    const away = !['idle', 'looking', 'dodging'].includes(next)
    if (away) home.classList.remove('gloved')
    caption.classList.toggle('away', away)
    editor.hidden = !away
    editor.className = next === 'smiling' ? 'talking smiling' : next === 'returning' ? 'smiling' : next
  }
  const ready = () => home.closest('.finished') && editor.hidden
  logo.after(note)

  const face = home.querySelector<SVGSVGElement>('.face')!
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const idle = () => ready() && activity === 'idle' && !caption.classList.contains('deadpan')

  document.querySelector('#copy')!.addEventListener('copied', () => {
    if (!motion.matches || !caption.classList.contains('finished') || !idle()) return
    face.querySelector('.glance')!.animate([{ opacity: 1 }, { opacity: 1 }], 230)
    face.animate([
      { translate: '0 0', scale: '1' },
      { translate: '0 3px', scale: '1.06 .9', offset: .18 },
      { translate: '0 -19px', scale: '.97 1.04', offset: .48 },
      { translate: '0 2px', scale: '1.05 .95', offset: .82 },
      { translate: '0 0', scale: '1' },
    ], { delay: 160, duration: 480, easing: 'ease-in-out' })
  })

  function moveToInstall(instant = false) {
    if (caption.parentElement !== initialHome) return
    const from = caption.getBoundingClientRect()
    caption.classList.add('finished')
    install.after(caption)
    const to = caption.getBoundingClientRect()
    if (!instant && (to.top < 0 || to.bottom > innerHeight)) {
      install.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' })
    }
    if (!instant && !reduced && editor.hidden) {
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

  let landed = 0
  let repeatPokes: number[] = []
  let hasDodged = false
  let frame = 0
  let reactionTimer: number
  const impacts = new Set<number>()
  let recoil: Animation | undefined
  let prankPending = false
  function relax() {
    if (!editor.hidden) return
    const dodged = activity === 'dodging'
    act('idle')
    if (dodged) speech.resume(true)
  }
  function reset(resume = true) {
    const interrupted = !editor.hidden || activity === 'dodging'
    cancelAnimationFrame(frame)
    clearTimeout(reactionTimer)
    for (const id of impacts) clearTimeout(id)
    impacts.clear()
    home.classList.remove('swing')
    recoil?.cancel()
    prankPending = false
    home.classList.remove('hit')
    hasDodged = false
    landed = 0
    repeatPokes = []
    home.classList.remove('gloved')
    act('idle')
    bullies = false
    eyes.removeAttribute('transform')
    tool.style.transform = ''
    note.classList.remove('visible')
    logo.style.clipPath = ''
    note.style.clipPath = ''
    if (interrupted && resume) speech.resume()
  }
  let width = innerWidth
  window.addEventListener('resize', () => {
    if (width !== innerWidth && !editor.hidden) reset()
    width = innerWidth
  })
  function positionGlove(event: PointerEvent) {
    if (!ready() || event.pointerType !== 'mouse') return
    const box = home.getBoundingClientRect()
    home.style.setProperty('--glove-x', `${event.clientX - box.left}px`)
    home.style.setProperty('--glove-y', `${event.clientY - box.top}px`)
    home.classList.add('gloved')
  }
  home.onpointerenter = home.onpointermove = home.onpointerdown = positionGlove
  home.onpointerleave = home.onpointercancel = () => {
    home.classList.remove('gloved')
    if (activity !== 'dodging') relax()
  }
  home.onblur = relax
  document.addEventListener('pointermove', event => {
    if (!ready() || activity === 'dodging' || event.pointerType !== 'mouse') return
    const box = home.getBoundingClientRect()
    const x = event.clientX - box.left - box.width / 2
    const y = event.clientY - box.top - box.height / 2
    const distance = Math.hypot(x, y)
    const next = distance < 145 ? 'looking' : 'idle'
    if (activity !== next) act(next)
    if (distance < 145) {
      const scale = 2 / Math.max(distance, 16)
      eyes.setAttribute('transform', `translate(${Math.round(x * scale)} ${Math.round(y * scale)})`)
    }
  })

  function dodge() {
    const box = home.getBoundingClientRect()
    const edge = Math.max(0, home.closest('figure, section')!.getBoundingClientRect().left)
    // Leave room for the 58% sidestep, tilt and spring overshoot.
    home.classList.toggle('dodge-right', box.left - edge < box.width * .8)
    speech.leave()
    act('dodging')
    hasDodged = true
  }

  function impact(side: number) {
    home.classList.remove('swing')
    home.classList.add('hit')
    recoil?.cancel()
    if (motion.matches) {
      recoil = face.animate([
        { rotate: '0deg', scale: '1' },
        { rotate: `${side * 12}deg`, scale: '1.08 .84', offset: .18 },
        { rotate: `${side * -5}deg`, scale: '.97 1.04', offset: .62 },
        { rotate: '0deg', scale: '1' },
      ], { duration: 185, easing: 'ease-out' })
    }
  }

  home.onclick = () => {
    if (!ready() || prankPending) return
    clearTimeout(reactionTimer)
    if (!hasDodged) {
      miss()
      dodge()
      reactionTimer = window.setTimeout(() => {
        if (activity === 'dodging') relax()
      }, 650)
      return
    }
    const delay = visualDelay(punch())
    if (activity === 'dodging') relax()
    const side = ++landed % 2 ? 1 : -1
    if (delay) {
      home.classList.add('swing')
      const id = window.setTimeout(() => {
        impacts.delete(id)
        impact(side)
      }, delay)
      impacts.add(id)
    } else impact(side)
    // Give the last hit time to register before flying away.
    if (bullies) {
      // Only the follow-up “This is fine” reaction needs rapid hits.
      const now = performance.now()
      repeatPokes = repeatPokes.filter(t => now - t < 1500)
      repeatPokes.push(now)
      prankPending = repeatPokes.length >= 4
    } else {
      prankPending = landed === 3
    }
    reactionTimer = window.setTimeout(() => {
      home.classList.remove('hit')
      if (!prankPending) return
      prankPending = false
      landed = 0
      repeatPokes = []
      if (bullies) reactions.onRepeatPokes()
      else void prank()
    }, delay + 190)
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

  function showGraffiti() {
    bullies = true
    hasDodged = true
    note.classList.add('visible')
    logo.style.clipPath = 'inset(0 0 0 100%)'
  }

  async function prank(from: 'start' | 'writing' | 'talking' = 'start') {
    const startedAtInstall = caption.parentElement !== initialHome
    const origin = position(home.querySelector('svg')!)
    const mark = position(logo)
    const brand = position(document.querySelector('.brand')!)
    const previousScroll = scrollY
    speech.leave()
    act('flying')
    place(origin.x, origin.y)
    if (scrollY > mark.y - 20) window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
    if (from === 'start') {
      await fly(mark.x - 58, mark.y + 16, 850)
      act('erasing')
      await tween(reduced ? 1 : 1050, t => {
        const x = t * logo.width
        place(mark.x - 58 + x, mark.y + 16 + Math.sin(t * Math.PI * 12) * 8)
        logo.style.clipPath = `inset(0 0 0 ${x}px)`
      })
      act('flying')
      await fly(mark.x - 58, mark.y + 20, 360)
    } else place(mark.x - 58, mark.y + 20)
    showGraffiti()
    if (from !== 'talking') {
      await write()
      act('flying')
      await fly(brand.x, mark.y + 112, 540)
    } else place(brand.x, mark.y + 112)
    act('talking')
    speech.speak([remark, punchline])
    await tween(1650, () => {})
    act('smiling')
    await tween(2100, () => {})
    act('returning')
    if (previousScroll && scrollY === 0) window.scrollTo({ top: previousScroll, behavior: reduced ? 'instant' : 'smooth' })
    const destination = position(home)
    await fly(destination.x + 7, destination.y + 6, 900)
    act('idle')
    if (startedAtInstall) reactions.onInstallReturn()
    speech.resume()
  }

  async function write() {
    act('writing')
    const length = ink.getTotalLength()
    note.style.clipPath = 'inset(0 100% 0 0)'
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
  }
  return { reset, moveToInstall, returnToDemo, prank, showGraffiti, dodge }
}
