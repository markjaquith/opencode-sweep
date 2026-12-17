import { test, expect, type Page } from '@playwright/test'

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

test('full playback, handoff, scare, four punches, graffiti, install and replay', async ({ page, hasTouch }) => {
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
  if (!hasTouch) await expect(page.locator('#bristol')).toHaveClass(/gloved/)
  for (let i = 0; i < 3; i++) await hit('#bristol')
  const editor = page.locator('#editor')
  for (const phase of ['erasing', 'writing', 'talking', 'smiling', 'returning']) {
    await expect(page.locator('.companion')).toHaveAttribute('data-activity', phase, { timeout: 6500 })
    if (phase === 'talking') await expect(editor.locator('.bubble')).toBeInViewport()
    await fits(page)
  }
  await expect(editor).toBeHidden()
  await expect(page.locator('#graffiti')).toBeVisible()
  for (let i = 0; i < 4; i++) await hit('#bristol')
  await expect(page.locator('#thought')).toHaveText('This is fine.')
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
  for (let i = 0; i < 4; i++) await page.click('#bristol')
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
