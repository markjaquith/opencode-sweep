import { test, expect, type Page } from '@playwright/test'
import { silenceAudio } from './silence.mjs'

test.beforeEach(async ({ context }) => {
  await context.addInitScript(silenceAudio)
})

async function send(page: Page, text: string) {
  const input = page.locator('#command-line')
  await input.fill(text)
  await input.press('Enter')
}

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(e => e.message)).toEqual([])
})

test('floating mute stays fixed and shares state with the player', async ({ page }) => {
  await page.goto('/')
  const floating = page.locator('#site-sound')
  const player = page.locator('#sound')
  await floating.click()
  await expect(player).toHaveAccessibleName('Unmute demo')
  const position = await floating.boundingBox()
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
  expect(await floating.boundingBox()).toEqual(position)
  await page.click('#start-demo')
  await expect(floating).toHaveAccessibleName('Unmute demo')
  await player.click()
  await expect(floating).toHaveAccessibleName('Mute demo')
})

test('both prompts schedule clicks and Sent before their visual frames', async ({ page }) => {
  await page.goto('/')
  const result = page.evaluate(() => new Promise<{ key: string, duration: number, lead: number, offset: number }[]>(resolve => {
    const sounds: { audio: AudioContext, duration: number, when: number, lead: number }[] = []
    const keys: { key: string, duration: number, lead: number, offset: number }[] = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when = 0, ...args) {
      const audio = this.context as AudioContext
      const duration = Math.round(this.buffer!.duration * 1000)
      if (duration === 120 || duration === 320) {
        sounds.push({ audio, duration, when, lead: Math.round(1000 * (when - audio.currentTime)) })
      }
      start.call(this, when, ...args)
    }
    const observer = new MutationObserver(records => {
      for (const record of records) for (const el of record.addedNodes) {
        if (el.nodeName !== 'KBD') continue
        const sound = sounds.shift()
        if (!sound) return resolve(keys)
        const { audio, duration, when, lead } = sound
        const stamp = audio.getOutputTimestamp?.()
        const delta = !audio.outputLatency && stamp?.contextTime && stamp.performanceTime
          ? stamp.performanceTime + (when - stamp.contextTime) * 1000 - performance.now()
          : (when - audio.currentTime + (audio.baseLatency || 0) + (audio.outputLatency || .025)) * 1000
        keys.push({ key: el.textContent!, duration, lead, offset: Math.round(delta + (duration === 320 ? 90 : 0)) })
        if (keys.length === 13) {
          observer.disconnect()
          resolve(keys)
        }
      }
    })
    observer.observe(document.querySelector('.keystrokes')!, { childList: true })
  }))
  await page.click('#start-demo')
  const keys = await result
  await test.info().attach('Audio timing (ms)', { body: JSON.stringify(keys), contentType: 'application/json' })
  expect(keys.map(k => k.key).join('')).toBe('/sweep↵Done?↵')
  for (const key of keys) {
    expect(key.duration).toBe(key.key === '↵' ? 320 : 120)
    expect(key.lead).toBeGreaterThan(0)
  }
})

test('idle audio sleeps, copy chimes before clipboard completion, and hidden tabs pause', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const root = document.documentElement
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const context = this.context
      const record = () => { root.dataset.audio = context.state }
      context.onstatechange = record
      record()
      if (this.buffer?.duration === .4) root.dataset.chime = 'played'
      start.apply(this, args)
    }
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => new Promise<void>(resolve => {
        root.dataset.clipboard = root.dataset.chime ?? 'silent'
        document.addEventListener('finish-copy', () => resolve(), { once: true })
      }),
    } })
  })
  const root = page.locator('html')
  await page.click('#start-demo')
  await expect(page.locator('figure')).toHaveAttribute('data-scene', 'scrolling')
  await page.click('#play')
  await page.click('#copy')
  await expect(root).toHaveAttribute('data-clipboard', 'played')
  await expect(page.locator('output')).toBeEmpty()
  await page.evaluate(() => document.dispatchEvent(new Event('finish-copy')))
  await expect(page.locator('output')).toHaveText('Copied!')
  await expect(root).toHaveAttribute('data-audio', 'suspended', { timeout: 15000 })
  await page.click('#copy')
  await expect(root).toHaveAttribute('data-audio', 'running')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(root).toHaveAttribute('data-audio', 'suspended')
  await expect(page.locator('.tag em')).toHaveCSS('animation-play-state', 'paused')
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    document.dispatchEvent(new Event('finish-copy'))
    delete document.documentElement.dataset.chime
  })
  await page.click('#sound')
  await page.click('#copy')
  await expect(root).toHaveAttribute('data-clipboard', 'silent')
})

test('speech and impact visuals account for buffered audio', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => .18 })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const root = document.documentElement
      const duration = Math.round(this.buffer!.duration * 1000)
      if (duration === 260) root.dataset.punch = String(performance.now())
      else root.dataset.voice ??= String(performance.now())
      start.apply(this, args)
    }
  })
  await page.click('#start-demo')
  await page.waitForSelector('#thought span:first-child:not([style*="opacity: 0"])')
  expect(await page.evaluate(() => performance.now() - Number(document.documentElement.dataset.voice))).toBeGreaterThan(140)
  await page.waitForSelector('figure[data-scene=handoff]', { timeout: 40000 })
  await page.click('#bristol')
  await page.click('#bristol')
  await page.waitForSelector('#bristol.hit')
  expect(await page.evaluate(() => performance.now() - Number(document.documentElement.dataset.punch))).toBeGreaterThan(140)
})

test('full playback, handoff, scare, dodge, three spaced hits, graffiti, install and replay', async ({ page, hasTouch }) => {
  const hit = (selector: string) => hasTouch ? page.tap(selector) : page.click(selector)
  await page.goto('/')
  await expect(page.locator('#scene-menu')).toHaveCount(0)
  const demo = page.locator('figure')
  const shortcuts = page.locator('.shortcuts')
  await expect(shortcuts).toBeHidden()
  await page.evaluate(() => {
    const figure = document.querySelector('figure')!
    new MutationObserver(() => {
      figure.dataset.visited = `${figure.dataset.visited ?? ''} ${figure.dataset.scene}`
    }).observe(figure, { attributes: true, attributeFilter: ['data-scene'] })
  })
  await hit('#start-demo')
  await expect(shortcuts).toBeHidden()
  await expect(demo).toHaveAttribute('data-scene', 'overwhelmed')
  await hit('#sound')
  await expect(page.locator('#sound')).toHaveAttribute('aria-label', 'Unmute demo')
  await hit('#sound')
  await hit('#play')
  await expect(demo).toHaveClass(/paused/)
  await expect(shortcuts).toBeHidden()
  await hit('#play')
  await expect(page.locator('.keystrokes.visible')).toContainText('/sweep', { timeout: 16000 })
  await expect(demo).toHaveAttribute('data-scene', 'relief', { timeout: 10000 })
  await expect(page.locator('#thought')).toBeInViewport()
  await expect(demo).toHaveAttribute('data-scene', 'handoff', { timeout: 20000 })
  if (hasTouch) await expect(shortcuts).toBeVisible()
  expect((await demo.getAttribute('data-visited'))?.trim().split(' ')).toEqual([
    'entrance', 'scrolling', 'dazed', 'overwhelmed', 'settle', 'thinking', 'sweep', 'folded', 'rise', 'surprise',
    'relief', 'descend', 'question', 'waiting', 'reply', 'handoff',
  ])
  if (hasTouch) await expect(page.locator('#command-line')).not.toBeFocused()
  await send(page, '/oops')
  await expect(page.locator('#thought')).toContainText('quite right')
  await send(page, 'hello')
  await hit('#dismiss')
  await send(page, 'hello again')
  await hit('#decoy')
  await expect(page.locator('#alarm')).toBeVisible()
  expect(await page.locator('#alarm .angry').evaluate(el => (el as SVGGraphicsElement).getBBox().width)).toBeGreaterThan(0)
  await expect(page.locator('#chill')).toBeInViewport()
  await hit('#chill')
  await expect(page.locator('#alarm')).toBeHidden()
  await expect(page.locator('#bristol .face')).toBeVisible()
  await hit('#bristol')
  await expect(page.locator('#bristol')).toHaveClass(/dodging/)
  await page.waitForFunction(() => {
    const button = document.querySelector('#bristol')!
    return button.querySelector('.face')!.getBoundingClientRect().left > button.getBoundingClientRect().left + 10
  }, null, { timeout: 1000 })
  await expect(page.locator('#bristol .smirk')).toBeVisible()
  await expect(page.locator('#bristol .ouch')).toBeHidden()
  if (!hasTouch) await expect(page.locator('#bristol')).toHaveClass(/gloved/)
  await hit('#bristol')
  await page.waitForSelector('#bristol .ouch')
  await expect(page.locator('#bristol .smirk')).toBeHidden()
  await expect(page.locator('#bristol .ouch')).toBeHidden()
  const editor = page.locator('#editor')
  await hit('#bristol')
  await page.waitForSelector('#bristol .ouch')
  await expect(page.locator('#bristol .ouch')).toBeHidden()
  await expect(editor).toBeHidden()
  // Wait beyond the former 1.5s combo window before the third landed punch.
  await page.waitForTimeout(1600)
  await hit('#bristol')
  for (const phase of ['erasing', 'writing', 'talking', 'smiling', 'returning']) {
    await expect(page.locator('.companion')).toHaveAttribute('data-activity', phase, { timeout: 6500 })
    if (phase === 'talking') await expect(editor.locator('.bubble')).toBeInViewport()
    await fits(page)
  }
  await expect(editor).toBeHidden()
  await expect(page.locator('#graffiti')).toBeVisible()
  const thought = page.locator('#thought')
  for (let round = 0; round < 2; round++) {
    await expect(thought).not.toHaveText('This is fine.')
    await hit('#bristol')
    await hit('#bristol')
    await page.waitForTimeout(1600)
    await expect(thought).not.toHaveText('This is fine.')
    await hit('#bristol')
    await expect(thought).toHaveText('This is fine.')
  }
  if (hasTouch) await hit('.shortcuts button:first-child')
  else await send(page, '/sweep')
  await expect(demo).toHaveAttribute('data-scene', 'tucked')
  await hit('#card')
  await expect(demo).toHaveAttribute('data-scene', 'success')
  await expect(page.locator('.install + .companion #bristol')).toBeInViewport()
  await hit('#replay')
  await expect(shortcuts).toBeHidden()
  await expect(page.locator('figcaption #bristol')).toBeVisible()
  await expect(page.locator('#graffiti')).toBeHidden()
})

test('reduced motion, reverse order, both pranks from install', async ({ page, hasTouch }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('#start-demo')).toBeHidden()
  await page.click('#copy')
  await expect(page.locator('output')).not.toBeEmpty()
  if (hasTouch) await page.tap('.shortcuts button:last-child')
  else await send(page, '/unsweep')
  await expect(page.locator('article')).toBeVisible()
  await send(page, '/sweep')
  await expect(page.locator('.install + .companion')).toBeVisible()
  await send(page, 'question')
  await page.keyboard.press('x')
  await expect(page.locator('#alarm')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#alarm')).toBeHidden()
  await page.click('#bristol')
  await expect(page.locator('#bristol')).toHaveClass(/dodge-right/)
  expect(await page.locator('#bristol .face').evaluate(face => new DOMMatrix(getComputedStyle(face).transform).e)).toBe(0)
  for (let i = 0; i < 3; i++) await page.click('#bristol')
  await expect(page.locator('#editor .bubble')).toBeVisible()
  await expect(page.locator('.install + .companion #thought')).toHaveText('Go install it!', { timeout: 8000 })
})

test('phone through tablet, landscape, and studio size gate', async ({ page }) => {
  await page.goto('/')
  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [844, 390], [768, 1024], [901, 750]]) {
    await page.setViewportSize({ width, height })
    await fits(page)
    await expect(page.locator('#copy')).toBeVisible()
    expect(await page.locator('.install').evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/studio/')
  await expect(page.locator('#small-screen')).toContainText('bigger screen')
  await expect(page.locator('#script')).toBeHidden()
  await expect(page.locator('#track button')).toHaveCount(0)
  await page.setViewportSize({ width: 1200, height: 850 })
  await expect(page.locator('#track button').first()).toBeVisible()
})
