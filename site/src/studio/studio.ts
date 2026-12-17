import { syllable } from 'syllable'
import { lines, spokenWord } from '../dialogue'
import { setupSpeech, type Tone } from '../speech'
import { enableSound } from '../sound'
import { editText, scoreFor, serialize, setNote, wordsFor } from './score'

type Line = keyof typeof lines
const keys = Object.keys(lines) as Line[]
const tones: Tone[] = ['~~', '~', '=', '^', '^^']
const levels = ['Low', 'Down', 'Mid', 'Up', 'High', 'Auto']
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const picker = get<HTMLSelectElement>('lines')
const text = get<HTMLTextAreaElement>('script')
const track = get('track')
const status = get('status')
const listen = get<HTMLButtonElement>('listen')
const storage = 'sweep:line-studio:v1'
const original = Object.fromEntries(keys.map(key => [key, serialize(wordsFor(lines[key]))]))
const edits: Partial<Record<Line, string>> = {}
const history = new Map<Line, string[]>()
let key: Line = 'expanded'
try {
  const saved = JSON.parse(localStorage.getItem(storage) ?? '{}')
  if (keys.includes(saved.key)) key = saved.key
  for (const k of keys) {
    const value = saved.edits?.[k]
    if (typeof value === 'string' && value && value !== original[k]) edits[k] = value
  }
} catch { status.textContent = 'Browser storage unavailable' }
const requested = new URLSearchParams(location.search).get('line') as Line
if (keys.includes(requested)) key = requested

let words = wordsFor(lines[key])
let selected = 0
let pending: number
let revision = 0
let lastKeystroke = 0
const stresses: Record<string, string> = JSON.parse(document.body.dataset.stresses!)
// Pages has no pronunciation server. Only estimate words outside the baked script.
function estimateNewWords() {
  for (const token of words) {
    const word = spokenWord(token.text)
    if (word && !Object.hasOwn(stresses, word)) stresses[word] = '1'.padEnd(syllable(word), '0')
  }
}
let score = scoreFor(words, stresses)
const speech = setupSpeech(get('preview'), false, stresses, index => {
  track.querySelector('.playing')?.classList.remove('playing')
  const chip = track.querySelectorAll('button')[index]
  if (!chip) return
  chip.classList.add('playing')
  const box = chip.getBoundingClientRect()
  const bounds = track.getBoundingClientRect()
  if (box.left < bounds.left || box.right > bounds.right) {
    track.scrollLeft += box.left - bounds.left - 16
  }
})

function save() {
  const count = Object.keys(edits).length
  get('changes').textContent = count ? `${count} edited` : ''
  get<HTMLButtonElement>('reset').disabled = !edits[key] && !!words.length
  get<HTMLButtonElement>('undo').disabled = !history.get(key)?.length
  get('fallback').hidden = true
  keys.forEach((k, i) => {
    const title = k[0].toUpperCase() + k.slice(1)
    picker.options[i].text = `${String(i + 1).padStart(2, '0')}  /  ${title}${edits[k] ? '  •' : ''}`
  })
  try { localStorage.setItem(storage, JSON.stringify({ key, edits })) }
  catch { status.textContent = 'Browser storage unavailable' }
}

function preview(delay = 0) {
  clearTimeout(pending)
  const id = ++revision
  if (!words.length) return speech.reset()
  const script = serialize(words)
  // Keep the bubble in place while waiting for a pause in typing.
  speech.say(script, true)
  if (!import.meta.env.DEV) {
    pending = window.setTimeout(() => speech.say(script), delay)
    return
  }
  pending = window.setTimeout(async () => {
    try {
      const response = await fetch(`/studio/stresses?text=${encodeURIComponent(text.value)}`)
      if (!response.ok) throw Error()
      const patterns = await response.json()
      if (id !== revision) return
      const old = score[selected]
      Object.assign(stresses, patterns)
      const updated = scoreFor(words, stresses)
      if (updated.some((beat, i) => beat.count !== score[i]?.count)) {
        selected = Math.max(0, updated.findIndex(beat => beat.index === old?.index && beat.syllable === old?.syllable))
        draw()
      }
    } catch {
      if (id === revision) status.textContent = 'Using cached pronunciations'
    }
    if (id === revision) speech.say(script)
  }, delay)
}

function select(index: number) {
  selected = index
  const note = score[index]
  const word = note && words[note.index]
  get('selected').textContent = word ? `“${word.text}”${note.count > 1 ? ` · ${note.syllable + 1}/${note.count}` : ''}` : 'Add a word'
  for (const button of document.querySelectorAll<HTMLButtonElement>('.inspector button')) {
    button.disabled = !word
    const active = button.id === 'stress' ? note?.stressed : button.id === 'code' ? word?.code : note?.tone === button.dataset.tone
    button.setAttribute('aria-pressed', String(!!active))
  }
  track.querySelectorAll('button').forEach((chip, i) => chip.setAttribute('aria-pressed', String(i === index)))
}

function commit(before: string, delay = 0) {
  const line = serialize(words)
  const typing = delay > 0
  const now = Date.now()
  if (before !== line && (!typing || now - lastKeystroke > 600)) {
    const stack = history.get(key) ?? []
    stack.push(before)
    history.set(key, stack.slice(-100))
  }
  lastKeystroke = typing ? now : 0
  if (line && line !== original[key]) edits[key] = line
  else delete edits[key]
  status.textContent = ''
  draw()
  preview(delay)
}

function changeTone(tone: Tone) {
  const before = serialize(words)
  const note = score[selected]
  setNote(words[note.index], stresses, note.syllable, { tone })
  commit(before)
}

function editWord(index: number) {
  const match = [...text.value.matchAll(/\S+/g)][index]
  text.focus()
  text.setSelectionRange(match.index, match.index + match[0].length)
}

function draw() {
  const scroll = track.scrollLeft
  track.replaceChildren()
  if (!import.meta.env.DEV) estimateNewWords()
  score = scoreFor(words, stresses)
  let group: HTMLElement
  score.forEach((note, i) => {
    const word = words[note.index]
    if (note.syllable === 0) {
      group = document.createElement('div')
      group.className = 'word-group'
      if (note.count > 1) group.dataset.word = word.text
      track.append(group)
    }
    const chip = document.createElement('button')
    chip.textContent = note.label
    chip.classList.toggle('stressed', note.stressed)
    chip.classList.toggle('auto', !note.tone)
    const level = note.tone ? tones.indexOf(note.tone) - 2 : 0
    const label = note.tone ? levels[level + 2] : 'Auto'
    const name = `${word.text}, syllable ${note.syllable + 1} of ${note.count}, ${label}`
    chip.title = `${name} · Drag or use ↑ ↓ · B for emphasis`
    chip.setAttribute('aria-label', `${name}${note.stressed ? ', emphasized' : ''}`)
    chip.style.setProperty('--level', String(level))
    chip.onclick = () => select(i)
    chip.ondblclick = () => editWord(note.index)
    chip.onpointerdown = e => {
      if (e.button !== 0) return
      select(i)
      chip.setPointerCapture(e.pointerId)
      const step = parseFloat(getComputedStyle(track).getPropertyValue('--step'))
      let target = level
      chip.onpointermove = move => {
        target = Math.max(-2, Math.min(2, level + Math.round((e.clientY - move.clientY) / step)))
        chip.style.setProperty('--level', String(target))
      }
      chip.onpointercancel = () => chip.style.setProperty('--level', String(level))
      chip.onpointerup = () => {
        if (target !== level) changeTone(tones[target + 2])
      }
      chip.onlostpointercapture = () => { chip.onpointermove = null }
    }
    chip.onkeydown = event => {
      if (event.key === 'Enter') return editWord(note.index)
      if (!['ArrowUp', 'ArrowDown', 'b', 'B'].includes(event.key)) return
      event.preventDefault()
      select(i)
      if (event.key.toLowerCase() === 'b') get('stress').click()
      else changeTone(tones[Math.max(0, Math.min(4, level + (event.key === 'ArrowUp' ? 3 : 1)))])
      track.querySelectorAll('button')[i].focus()
    }
    group.append(chip)
  })
  track.scrollLeft = scroll
  listen.disabled = !words.length
  select(Math.max(0, Math.min(selected, score.length - 1)))
  save()
}

function load(next: Line, play = true) {
  key = next
  lastKeystroke = 0
  status.textContent = ''
  picker.value = key
  words = wordsFor(edits[key] ?? lines[key])
  text.value = words.map(w => w.text).join(' ')
  selected = Math.max(0, scoreFor(words, stresses).findIndex(n => n.tone || n.stressed))
  get('actor').dataset.face = ['overwhelmed', 'thinking'].includes(key) ? 'dizzy'
    : ['correction', 'fine', 'graffiti'].includes(key) ? 'neutral'
    : ['warning', 'explanation'].includes(key) ? 'angry' : 'happy'
  track.scrollLeft = 0
  draw()
  if (play) preview()
  else if (edits[key]) preview()
  else speech.say(serialize(words), true)
}

document.addEventListener('pointerdown', enableSound)
document.addEventListener('keydown', enableSound)
for (const k of keys) picker.add(new Option(k, k))
picker.onchange = () => load(picker.value as Line)
get('prev').onclick = () => load(keys[(keys.indexOf(key) + keys.length - 1) % keys.length])
get('next').onclick = () => load(keys[(keys.indexOf(key) + 1) % keys.length])
listen.onclick = () => preview()
text.oninput = () => {
  const before = serialize(words)
  words = editText(words, text.value)
  const index = (text.value.slice(0, text.selectionStart).match(/\S+/g)?.length ?? 1) - 1
  selected = scoreFor(words, stresses).findIndex(n => n.index === index)
  commit(before, 350)
}
levels.forEach((name, i) => {
  const button = document.createElement('button')
  button.textContent = name
  button.dataset.tone = tones[i] ?? ''
  button.onclick = () => changeTone(button.dataset.tone as Tone)
  get('levels').append(button)
})
get('stress').onclick = () => {
  const before = serialize(words)
  const note = score[selected]
  setNote(words[note.index], stresses, note.syllable, { stressed: !note.stressed })
  commit(before)
}
get('code').onclick = () => {
  const before = serialize(words)
  const word = words[score[selected].index]
  word.code = !word.code
  commit(before)
}
get('undo').onclick = () => {
  const previous = history.get(key)?.pop()
  if (previous === undefined) return
  words = wordsFor(previous)
  text.value = words.map(w => w.text).join(' ')
  commit(previous)
}
get('reset').onclick = () => {
  const before = serialize(words)
  words = wordsFor(lines[key])
  text.value = words.map(w => w.text).join(' ')
  commit(before)
}
get('copy-json').onclick = async () => {
  const changed = Object.keys(edits).length
  const json = JSON.stringify(changed ? edits : { [key]: serialize(words) }, null, 2)
  try {
    await navigator.clipboard.writeText(json)
    status.textContent = changed ? `Copied ${changed} edited line${changed === 1 ? '' : 's'}` : 'Copied current line'
  } catch {
    const fallback = get<HTMLTextAreaElement>('fallback')
    fallback.hidden = false
    fallback.value = json
    fallback.select()
    status.textContent = 'Select and copy the JSON below'
  }
}
load(key, false)
