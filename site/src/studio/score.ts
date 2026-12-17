import { directions, parseLine, type Direction } from '../speech'

export function wordsFor(line: string) {
  return parseLine(line).map(({ text, ...voice }) => ({
    ...voice, text: text.replaceAll('`', ''), code: text.includes('`'),
  }))
}
export type Word = ReturnType<typeof wordsFor>[number]

export function serialize(words: Word[]) {
  return words.map(({ text, tone, stressed, code, notes }, i) => {
    const [, body, punctuation] = text.match(/^(.+?)([.,!?;:]*)$/)!
    const start = stressed && !words[i - 1]?.stressed ? '**' : ''
    const end = stressed && !words[i + 1]?.stressed ? '**' : ''
    const tick = code ? '`' : ''
    const score = notes ? `{${notes.map(n => (n.tone || '_') + (n.stressed ? '!' : '')).join(',')}}` : ''
    return start + tone + tick + body + tick + tone + end + score + punctuation
  }).join(' ')
}

// Retain directions on both sides of an insertion, deletion or replacement.
export function editText(words: Word[], text: string) {
  const tokens = text.match(/\S+/g) ?? []
  let start = 0
  let tail = 0
  const limit = Math.min(words.length, tokens.length)
  while (start < limit && words[start].text === tokens[start]) start++
  while (tail < limit - start && words.at(-1 - tail)!.text === tokens.at(-1 - tail)) tail++
  return tokens.map((text, i): Word => {
    const old = i >= tokens.length - tail ? words[i + words.length - tokens.length]
      : i < words.length - tail ? words[i] : undefined
    return old ? { ...old, text } : { text, code: text.startsWith('/'), stressed: false, tone: '', notes: undefined }
  })
}

// The dictionary supplies the audible count. Approximate spelling boundaries
// between vowel groups for the labels, keeping common onsets and suffixes intact.
export function syllableLabels(text: string, count: number) {
  if (count === 1) return [text]
  const letters = text.replace(/[^a-z]+$/i, '')
  if (/^[A-Z]+$/.test(letters) && letters.length === count) {
    return [...letters.slice(0, -1), text.slice(count - 1)]
  }
  const vowels = [...letters.matchAll(/[aeiouy]+/gi)].map(m => [m.index, m.index + m[0].length])
  if (vowels.length > count && /e$/i.test(letters)) vowels.pop()
  const cuts: number[] = []
  for (let i = 1; i < vowels.length; i++) {
    const left = vowels[i - 1][1]
    const right = vowels[i][0]
    const gap = letters.slice(left, right)
    const suffix = letters.slice(right)
    const onset = gap.match(/(?:[cs]h|th|ph|[bcdfgpt][lr]|sw|st|[a-z])$/i)?.[0] ?? ''
    cuts.push(/^(ing|ior)$/i.test(suffix) ? right : right - onset.length)
  }
  if (cuts.length < count - 1 && /n['’]t$/i.test(letters)) cuts.push(letters.length - 3)
  for (const [start, end] of vowels) {
    for (let i = start + 1; i < end && cuts.length < count - 1; i++) cuts.push(i)
  }
  if (cuts.length !== count - 1) return Array.from({ length: count }, (_, i) => `${text}·${i + 1}`)
  cuts.sort((a, b) => a - b)
  return [0, ...cuts].map((start, i) => text.slice(start, cuts[i]))
}

export function scoreFor(words: Word[], stresses: Record<string, string>) {
  return words.flatMap((word, index) => {
    const notes = directions(word, stresses)
    const labels = syllableLabels(word.text, notes.length)
    return notes.map(({ tone, stressed }, syllable) => ({
      index, syllable, count: notes.length, label: labels[syllable], tone, stressed,
    }))
  })
}

export function setNote(word: Word, stresses: Record<string, string>, index: number, change: Partial<Direction>) {
  const notes = directions(word, stresses).map(({ tone, stressed }) => ({ tone, stressed }))
  Object.assign(notes[index], change)
  // Keep the original concise word markup whenever it describes the same notes.
  const simple = notes.every(n => n.stressed === notes[0].stressed) && notes.slice(0, -1).every(n => !n.tone)
  word.stressed = simple && notes[0].stressed
  word.tone = simple ? notes.at(-1)!.tone : ''
  word.notes = simple ? undefined : notes
}
