import { lines } from './dialogue'

export const scrollDuration = 7280
export const glide = 550
const thinking = scrollDuration + 300
export const firstKey = thinking + 1100
const rise = 600
const surprise = rise + glide + 300
const relief = surprise + 1200
const descend = relief + 3200
export const afterFold = descend + glide + 250
const replyDelay = 600

// Return times change on every replay because the typing is humanized.
function timeline(sent: number[]) {
  const fold = sent[0]
  const done = sent.at(-1)!
  return {
    scrolling: 0,
    dazed: 1050,
    overwhelmed: 1550,
    settle: scrollDuration - 260,
    thinking,
    sweep: firstKey,
    folded: fold,
    rise: fold + rise,
    surprise: fold + surprise,
    relief: fold + relief,
    descend: fold + descend,
    question: fold + afterFold,
    waiting: done,
    reply: done + replyDelay,
    handoff: done + replyDelay + 1600,
  }
}

type Cue = {
  position: 'history' | 'below' | 'card' | 'install'
  face: 'dizzy' | 'watching' | 'surprised' | 'happy'
  action: 'scroll' | 'move' | 'speak' | 'type' | 'read' | 'interactive'
  line: string
}

const dizzy = { position: 'below', face: 'dizzy' } as const
const relieved = { position: 'below', face: 'happy', line: lines.relieved } as const
const interactive = { position: 'below', face: 'happy', action: 'interactive' } as const

export const scenes = {
  scrolling: { position: 'history', face: 'happy', action: 'scroll', line: '' },
  dazed: { ...dizzy, position: 'history', action: 'scroll', line: '' },
  overwhelmed: { ...dizzy, position: 'history', action: 'scroll', line: lines.overwhelmed },
  settle: { ...dizzy, action: 'move', line: lines.overwhelmed },
  thinking: { ...dizzy, action: 'speak', line: lines.thinking },
  sweep: { ...dizzy, action: 'type', line: lines.thinking },
  folded: { position: 'below', face: 'watching', action: 'read', line: '' },
  rise: { position: 'card', face: 'watching', action: 'move', line: '' },
  surprise: { position: 'card', face: 'surprised', action: 'read', line: '' },
  relief: { ...relieved, position: 'card', action: 'speak' },
  descend: { ...relieved, action: 'move' },
  question: { ...relieved, action: 'type' },
  waiting: { ...relieved, action: 'read' },
  reply: { ...relieved, action: 'read' },
  handoff: { ...interactive, line: lines.handoff },
  tucked: { ...interactive, line: lines.folded },
  expanded: { ...interactive, line: lines.expanded },
  success: { ...interactive, position: 'install', line: lines.success },
  reminder: { ...interactive, position: 'install', line: lines.reminder },
} satisfies Record<keyof ReturnType<typeof timeline> | 'tucked' | 'expanded' | 'success' | 'reminder', Cue>

export type Scene = keyof typeof scenes
export type Chapter = keyof ReturnType<typeof timeline>
export type Transcript = 'open' | 'partial' | 'closed'

export function createStory(sent: number[]) {
  const times = timeline(sent)
  const chapters = (Object.keys(times) as Chapter[]).reverse()
  let scene: Scene = 'scrolling'
  let transcript: Transcript = 'open'
  let messageCount = 0
  const messages = sent.slice(1).flatMap(at => [at, at + replyDelay])
  let folded = false
  let expanded = false

  return {
    times,
    get scene() { return scene },
    get transcript() { return transcript },
    get messageCount() { return messageCount },
    advance(time: number) {
      scene = chapters.find(key => time >= times[key]) ?? 'overwhelmed'
      messageCount = messages.reduce((n, at) => time >= at ? n + 1 : n, 0)
      transcript = time < times.folded ? 'open' : messageCount ? 'partial' : 'closed'
    },
    // Only successful user transitions count, in either order.
    command(sweep: boolean) {
      if (sweep && transcript !== 'closed') {
        transcript = 'closed'
        folded = true
      } else if (transcript !== 'open') {
        transcript = 'open'
        expanded = true
      }
      scene = folded && expanded ? 'success' : transcript === 'closed' ? 'tucked' : 'expanded'
    },
    returnFromPrank() {
      if (scene === 'success') scene = 'reminder'
    },
  }
}
