import { chirp, visualDelay } from './sound'
import { spokenWord } from './dialogue'

const lightWords = new Set("a an the at in on of for to and or but that it it's i i'm me my we you you're your are were".split(' '))
type Stresses = Record<string, string>

// One or two marks fall/rise, =word= holds level, unmarked words use English phrasing.
export type Tone = '~~' | '~' | '=' | '^' | '^^' | ''
export type Direction = { tone: Tone, stressed: boolean }
// Optional syllable score: conversation{_,_,^!,~}. Auto = _, emphasis = !.
const score = /\{((?:~~?|\^\^?|=|_)!?(?:,(?:~~?|\^\^?|=|_)!?)*)\}(?=[.,!?;:]*$)/
export function parseLine(line: string) {
  let emphasis = false
  const words = (line.match(/\S+/g) ?? []).map(token => {
    let stressed = emphasis
    const plain = token.replace(/\*\*/g, () => {
      emphasis = !emphasis
      if (emphasis) stressed = true
      return ''
    })
    const notes = plain.match(score)?.[1].split(',').map(value => ({
      tone: value.replace(/[!_]/g, '') as Tone, stressed: value.endsWith('!'),
    }))
    const bare = plain.replace(score, '')
    const match = bare.match(/^(~~?|\^\^?|=)(.+?)\1([.,!?;:]*)$/)
    const text = match ? match[2] + match[3] : bare
    return { text, stressed, tone: (match?.[1] ?? '') as Tone, notes }
  })
  return words
}

export function directions(token: ReturnType<typeof parseLine>[number], stresses: Stresses) {
  const word = spokenWord(token.text)
  const pattern = Object.hasOwn(stresses, word) ? stresses[word] : '1'
  return Array.from(pattern, (stress, i) => {
    const last = i === pattern.length - 1
    const direction: Direction = token.notes?.[i] ?? { tone: last ? token.tone : '', stressed: token.stressed }
    return { ...direction, stress, last }
  })
}

export function speechBeats(line: string, stresses: Stresses) {
  const words = parseLine(line).map(token => {
    const parts = token.text.split(/`([^`]+)`/)
    const text = parts.join('')
    return { ...token, text, parts, word: spokenWord(text) }
  })
  let phraseStart = 0
  let sentenceStart = 0
  return words.map((token, i) => {
    const { text, parts, word } = token
    const terminal = /[.!?]$/.test(text)
    const comma = /[,;:][”’"')]*$/.test(text)
    const question = /\?[!]*$/.test(text)
    const wh = /^(what|where|when|why|who|how|which)$/.test(words[sentenceStart].word)
    const rising = question && !wh
    // CMU vowels: 1 = primary stress, 2 = secondary, 0 = unstressed.
    const syllables = directions(token, stresses)
    const position = i - phraseStart
    const notes = syllables.map(({ stress, last, tone, stressed }, j) => {
      const light = lightWords.has(word) && !stressed
      const pause = last ? (terminal ? 380 : comma ? 280 : 0) : 0
      const accent = !light && stress === '1'
      // Start each phrase high, then step down toward its closing cadence.
      const register = 2.5 - Math.min(position * .55, 5)
      const lift = stressed ? 5 : accent ? 3.5 : stress === '2' && !light ? 1 : -2
      // Let a final accented syllable peak before the pitch falls (com-PACT).
      let pitch = register + lift + (last && terminal && !rising && !accent ? -2 : 0)
      // Pick up into a stressed syllable, then release into its weaker tail.
      let bend = syllables[j + 1]?.stress === '1' ? 4 : accent ? -2 : 1
      if (accent && last && !terminal && !comma) bend = position === 0 ? 3 : -3
      if (last && comma) bend = 3
      if (last && terminal) bend = rising ? 7 : text.endsWith('...') ? 2 : -5
      // Pitch edits leave the syllable's rhythm and volume alone.
      if (tone) {
        [pitch, bend] = {
          '~~': [-6, -7], '~': [-3, -5], '=': [2, 0], '^': [5, 5], '^^': [8, 7],
        }[tone]
      }
      const duration = stressed ? 220 : (accent ? 100 : light ? 62 : 74) + (last && terminal ? 32 : 0)
      const gain = stressed ? .105 : accent ? .078 : light ? .046 : .058
      const gap = last ? (stressed ? 320 : 36) + pause : 15
      return { pitch, bend, duration, gain, stressed, delay: duration + gap }
    })
    if (terminal || comma) phraseStart = i + 1
    if (terminal) sentenceStart = i + 1
    return { parts, stressed: notes.some(note => note.stressed), notes }
  })
}

export function setupSpeech(bubble: HTMLElement, reduced: boolean, stresses: Stresses, onNote?: (index: number) => void) {
  let line = bubble.textContent!
  let timer: number
  const reveals = new Set<number>()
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
    for (const id of reveals) clearTimeout(id)
    reveals.clear()
    onNote?.(-1)
    for (const { word } of waiting) word.style.opacity = ''
    waiting = []
  }

  // Lay out complete lines first so neither the bubble nor Bristol shifts.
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
    let noteIndex = 0, wordIndex = 0
    function next() {
      const nextWord = waiting[wordIndex++]
      if (!nextWord) return
      const { word, beat } = nextWord
      let index = 0
      function burble() {
        const note = beat.notes[index++]
        const current = noteIndex++
        const delay = visualDelay(chirp(note), note.duration * .2)
        function reveal() {
          word.style.opacity = ''
          onNote?.(current)
          if (note.stressed) {
            word.classList.add('pulse')
            for (const animation of word.getAnimations()) animation.currentTime = 0
          }
        }
        // Keep audio cadence independent of speaker latency, even for short syllables.
        if (delay) {
          const id = window.setTimeout(() => {
            reveals.delete(id)
            reveal()
          }, delay)
          reveals.add(id)
        } else reveal()
        if (index < beat.notes.length) timer = window.setTimeout(burble, note.delay)
        else if (wordIndex < waiting.length) timer = window.setTimeout(next, note.delay)
        else if (onNote) timer = window.setTimeout(() => onNote(-1), delay + note.duration)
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
  function resume(instant = false) {
    away = false
    say(line, instant)
  }
  return { say, speak, reset, leave, resume }
}
