import { chirp } from './sound'
import { spokenWord } from './dialogue'

const lightWords = new Set("a an the at in on of for to and or but that it it's i i'm me my we you you're your are were".split(' '))
type Stresses = Record<string, string>

// **Phrases** stress each beat. ~Word~ falls, ^word^ rises. `Code` changes the lettering.
// Keep punctuation attached to its word so it adds a pause, not another chirp.
export function speechBeats(line: string, stresses: Stresses) {
  let emphasis = false
  const words = (line.match(/\S+/g) ?? []).map(token => {
    let stressed = emphasis
    const plain = token.replace(/\*\*/g, () => {
      emphasis = !emphasis
      if (emphasis) stressed = true
      return ''
    })
    const tone = plain.match(/^([~^])([^~^]+)\1/)
    const parts = (tone ? plain.replace(tone[0], tone[2]) : plain).split(/`([^`]+)`/)
    const text = parts.join('')
    return { text, parts, stressed, tone: tone?.[1], word: spokenWord(text) }
  })

  let phraseStart = 0
  let sentenceStart = 0
  return words.map(({ text, parts, stressed, tone, word }, i) => {
    const terminal = /[.!?]$/.test(text)
    const comma = /[,;:]$/.test(text)
    const question = /\?[!]*$/.test(text)
    const wh = /^(what|where|when|why|who|how|which)$/.test(words[sentenceStart].word)
    const rising = question && !wh
    const light = lightWords.has(word) && !stressed
    // CMU vowels: 1 = primary stress, 2 = secondary, 0 = unstressed.
    const pattern = Object.hasOwn(stresses, word) ? stresses[word] : '1'
    const position = i - phraseStart
    const notes = Array.from(pattern, (stress, j) => {
      const last = j === pattern.length - 1
      const pause = last ? (terminal ? 380 : comma ? 85 : 0) : 0
      if (tone === '~') return { pitch: -3, bend: -5, duration: 310, gain: .072, delay: 360 + pause }
      if (tone === '^' && last) return { pitch: 5, bend: 5, duration: 170, gain: .085, delay: 206 + pause }
      const accent = !light && stress === '1'
      // Start each phrase high, then step down toward its closing cadence.
      const register = 2.5 - Math.min(position * .55, 5)
      const lift = stressed ? 5 : accent ? 3.5 : stress === '2' && !light ? 1 : -2
      // Let a final accented syllable peak before the pitch falls (com-PACT).
      const pitch = register + lift + (last && terminal && !rising && !accent ? -2 : 0)
      // Pick up into a stressed syllable, then release into its weaker tail.
      let bend = pattern[j + 1] === '1' ? 4 : accent ? -2 : 1
      if (accent && last && !terminal && !comma) bend = position === 0 ? 3 : -3
      if (last && comma) bend = 3
      if (last && terminal) bend = rising ? 7 : text.endsWith('...') ? 2 : -5
      const duration = stressed ? 220 : (accent ? 100 : light ? 62 : 74) + (last && terminal ? 32 : 0)
      const gain = stressed ? .105 : accent ? .078 : light ? .046 : .058
      const gap = last ? (stressed ? 320 : 36) + pause : 15
      return { pitch, bend, duration, gain, delay: duration + gap }
    })
    if (terminal || comma) phraseStart = i + 1
    if (terminal) sentenceStart = i + 1
    return { parts, stressed, notes }
  })
}

export function setupSpeech(bubble: HTMLElement, reduced: boolean, stresses: Stresses) {
  let line = bubble.textContent!
  let timer: number
  let waiting: { word: HTMLElement, beat: ReturnType<typeof speechBeats>[number] }[] = []
  let away = false

  // Balanced wrapping shortens the lines without shrinking their container.
  function fitBubble(element: HTMLElement) {
    element.style.width = ''
    if (!element.offsetWidth) return
    const words = Array.from(element.children) as HTMLElement[]
    if (!words.length) return
    const right = Math.max(...words.map(word => word.offsetLeft + word.offsetWidth))
    const padding = parseFloat(getComputedStyle(element).paddingRight)
    element.style.width = `${right + padding + element.offsetWidth - element.clientWidth + 1}px`
  }

  function refit() {
    document.querySelectorAll<HTMLElement>('.bubble').forEach(fitBubble)
  }
  window.addEventListener('resize', refit)
  document.fonts.addEventListener('loadingdone', refit)

  function stop() {
    clearTimeout(timer)
    for (const { word } of waiting) word.style.opacity = ''
    waiting = []
  }

  // Lay out complete lines first so neither the bubble nor the mascot shifts.
  function deliver(instant: boolean, lines: [HTMLElement, string][]) {
    stop()
    for (const [element, text] of lines) {
      element.replaceChildren()
      for (const beat of speechBeats(text, stresses)) {
        if (element.childElementCount) element.append(' ')
        const word = document.createElement('span')
        if (beat.stressed) word.className = 'speech-emphasis'
        beat.parts.forEach((part, i) => {
          if (i % 2 === 0) return word.append(part)
          const code = document.createElement('code')
          code.textContent = part
          word.append(code)
        })
        word.style.opacity = '0'
        element.append(word)
        waiting.push({ word, beat })
      }
      if (element.matches('.bubble')) fitBubble(element)
    }
    function next() {
      const nextWord = waiting.shift()
      if (!nextWord) return
      const { word, beat } = nextWord
      word.style.opacity = ''
      if (beat.stressed) word.classList.add('pulse')
      // Share one timer with the reveal so interruptions cancel the remaining syllables too.
      let index = 0
      function burble() {
        const note = beat.notes[index++]
        chirp(note)
        if (index < beat.notes.length) timer = window.setTimeout(burble, note.delay)
        else if (waiting.length) timer = window.setTimeout(next, note.delay)
      }
      burble()
    }
    if (instant || reduced) stop()
    else next()
  }

  function speak(...lines: [HTMLElement, string][]) {
    deliver(false, lines)
  }
  function say(text: string, instant = false) {
    line = text
    if (!away) deliver(instant, [[bubble, line]])
  }
  function reset() {
    stop()
    away = false
    line = ''
    bubble.replaceChildren()
  }
  function leave() {
    away = true
    stop()
  }
  function resume() {
    away = false
    say(line)
  }
  return { say, speak, reset, leave, resume }
}
