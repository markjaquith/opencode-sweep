// Run the built demo inside Safari itself without enabling remote automation.
// The checks are injected only into this loopback server's HTML response.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { silenceAudio } from './silence.mjs'

async function exercise() {
  const get = selector => document.querySelector(selector)
  const click = selector => get(selector).click()
  async function until(selector, ms = 20000) {
    // Reduced motion can make the writing phase last a single frame.
    if (!get(selector)) await new Promise((resolve, reject) => {
      const observer = new MutationObserver(() => {
        if (!get(selector)) return
        clearTimeout(timer)
        observer.disconnect()
        resolve()
      })
      const timer = setTimeout(() => {
        observer.disconnect()
        reject(Error(`Timed out: ${selector}, scene=${get('figure').dataset.scene}, activity=${get('.companion').dataset.activity}`))
      }, ms)
      observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-scene', 'class', 'open'] })
    })
    if (document.documentElement.scrollWidth > innerWidth + 1) throw Error(`Overflow at ${selector}`)
    void fetch('/progress', { method: 'POST', body: selector })
  }
  const report = result => fetch('/result', { method: 'POST', body: JSON.stringify({ result, ua: navigator.userAgent }) })
  window.onerror = message => report(String(message))
  try {
    click(get('#start-demo').hidden ? '#play' : '#start-demo')
    await until('.keystrokes.visible', 60000)
    await until('figure[data-scene="relief"]', 40000)
    await until('figure[data-scene="handoff"]', 60000)
    const input = get('#command-line')
    function send(value) {
      input.value = value
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    }
    send('Hello!')
    click('#decoy')
    await until('#alarm[open]')
    click('#chill')
    await until('#alarm:not([open])')
    if (innerWidth <= 900) click('.shortcuts button')
    else send('/sweep')
    await until('figure[data-scene="tucked"]')
    click('#card')
    await until('.install + .companion')
    await Promise.all(get('.companion').getAnimations().map(animation => animation.finished))
    for (let i = 0; i < 4; i++) click('#bristol')
    await until('#editor.writing')
    await until('#editor.talking')
    await until('figure[data-scene="reminder"]')
    click('#replay')
    await until('figure[data-scene="overwhelmed"]')
    await report('pass')
  } catch (error) {
    await report(String(error))
  }
}

const types = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  if (['/progress', '/result'].includes(req.url) && req.method === 'POST') {
    let body = ''
    for await (const chunk of req) body += chunk
    console.log(body)
    res.end()
    if (req.url === '/progress') return
    process.exitCode = JSON.parse(body).result === 'pass' ? 0 : 1
    clearTimeout(timeout)
    server.close()
  } else if (req.url === '/') {
    console.log('Opened by', req.headers['user-agent'])
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(readFileSync('dist/index.html', 'utf8').replace('</body>',
      `<script>(${silenceAudio})(); window.addEventListener('load', ${exercise})</script></body>`))
  } else if (/^\/(?:_astro\/)?[\w.-]+$/.test(req.url) && types[extname(req.url)]) {
    res.setHeader('Content-Type', types[extname(req.url)])
    res.end(readFileSync(`dist${req.url}`))
  } else {
    res.writeHead(404).end()
  }
})
const timeout = setTimeout(() => { throw Error('Safari did not report results') }, 240000)
server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`
  if (process.argv[2]) execFileSync('xcrun', ['simctl', 'openurl', process.argv[2], url])
  else execFileSync('open', ['-a', 'Safari', url])
})
