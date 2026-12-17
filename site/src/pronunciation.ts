// Server only. The browser needs just the stress digits of words in the script.
import { dictionary } from 'cmu-pronouncing-dictionary'
import { syllable } from 'syllable'
import { spokenWord } from './dialogue'

export function stressesFor(text: string, includeMonosyllables = false) {
  const stresses: Record<string, string> = {}
  for (const token of text.split(/\s+/)) {
    const word = spokenWord(token)
    if (!word) continue
    const phones = Object.hasOwn(dictionary, word) ? dictionary[word] : undefined
    const pattern = phones?.match(/\d/g)?.join('') ?? '1'.padEnd(syllable(word), '0')
    if (includeMonosyllables || pattern !== '1') stresses[word] = pattern
  }
  // The dialogue uses the verb com-PACT, and the command un-SWEEP.
  stresses.compact = '01'
  stresses.unsweep = '01'
  return stresses
}
