import { expect, test } from 'bun:test'
import { createStory } from '../src/scenes'

test('jumping to a scene restores the transcript without earning tutorial progress', () => {
  const story = createStory([12000, 19500])
  story.advance(story.times.surprise)
  expect(story.transcript).toBe('closed')
  story.advance(story.times.waiting)
  expect(story.transcript).toBe('partial')
  expect(story.messageCount).toBe(1)
  story.advance(story.times.handoff)
  expect(story.messageCount).toBe(2)
  story.command(false)
  expect(story.scene).toBe('expanded')
  story.command(true)
  expect(story.scene).toBe('success')
})

test('the same toggle can earn both results; a no-op cannot', () => {
  const story = createStory([12000, 19500])
  story.advance(story.times.thinking)
  story.command(false)
  story.command(true)
  expect(story.scene).toBe('tucked')
  story.command(true)
  expect(story.transcript).toBe('open')
  expect(story.scene).toBe('success')
  story.returnFromPrank()
  expect(story.scene).toBe('reminder')
})

test('taking over before the reply preserves the pending prompt', () => {
  const story = createStory([12000, 19500])
  story.advance(story.times.reply - 1)
  story.command(true)
  expect(story.transcript).toBe('closed')
  story.command(false)
  expect(story.messageCount).toBe(1)
})
