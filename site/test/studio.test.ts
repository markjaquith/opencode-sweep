import { expect, test } from 'bun:test'
import { lines } from '../src/dialogue'
import { speechBeats } from '../src/speech'
import { editText, scoreFor, serialize, setNote, wordsFor } from '../src/studio/score'

test('moving a syllable across the pitch track leaves the rhythm unchanged', () => {
  const rhythm = (line: string) => speechBeats(line, { context: '10' })[0].notes
    .map(({ duration, delay }) => [duration, delay])
  for (const tone of ['~~', '~', '=', '^', '^^']) {
    expect(rhythm(`context{${tone},${tone}},`)).toEqual(rhythm('context,'))
  }
})

test('commas pause only after the final syllable, including with edited notes', () => {
  const delays = (line: string) => speechBeats(line, { context: '10' })[0].notes.map(n => n.delay)
  const [first, last] = delays('context{^,~} and')
  expect(delays('context{^,~}, and')).toEqual([first, last + 280])
  expect(delays('“context,” and')[1]).toBeGreaterThan(delays('context and')[1])
})

test('all current dialogue round-trips through the studio without changing markup', () => {
  for (const line of Object.values(lines)) expect(serialize(wordsFor(line))).toBe(line)
})

test('word edits retain surrounding directions and distinguish repeated words', () => {
  const words = wordsFor('Go ^go^ **now**.')
  const longer = editText(words, 'Go go right now.')
  expect(serialize(longer)).toBe('Go ^go^ right **now**.')
  expect(serialize(editText(longer, 'Go go right away!'))).toBe('Go ^go^ right **away**!')
})

test('the exported pitch levels sound distinct and keep the punctuation and stress', () => {
  const beats = speechBeats('~~hi~~ ~hi~ =hi= ^hi^ **^^hi^^**!', {})
  const notes = beats.map(beat => beat.notes[0])
  expect(notes.map(note => Math.sign(note.bend))).toEqual([-1, -1, 0, 1, 1])
  expect(notes.every((note, i) => !i || note.pitch > notes[i - 1].pitch)).toBe(true)
  expect(beats.at(-1)?.parts).toEqual(['hi!'])
  expect(beats.at(-1)?.stressed).toBe(true)
})

test('syllable pitch and emphasis survive JSON export, without changing the rest of the word', () => {
  const stresses = { conversation: '2010' }
  const words = wordsFor('A conversation.')
  expect(scoreFor(words, stresses).map(n => n.label)).toEqual(['A', 'con', 'ver', 'sa', 'tion.'])
  setNote(words[1], stresses, 1, { tone: '^^' })
  setNote(words[1], stresses, 2, { tone: '~', stressed: true })
  const line = JSON.parse(JSON.stringify({ line: serialize(words) })).line
  const beat = speechBeats(line, stresses)[1]
  const original = speechBeats('A conversation.', stresses)[1]
  expect(beat.parts).toEqual(['conversation.'])
  expect(beat.notes[0]).toEqual(original.notes[0])
  expect(beat.notes[1].bend).toBeGreaterThan(0)
  expect(beat.notes[2].bend).toBeLessThan(0)
  expect(beat.notes.map(n => n.stressed)).toEqual([false, false, true, false])
  expect(beat.notes[3]).toEqual(original.notes[3])
  expect(scoreFor(wordsFor(line), stresses)).toEqual(scoreFor(words, stresses))
})
