import { describe, it, expect } from 'vitest'
import type { Fixture } from '../../shared/types'
import { fixtureBrightness, setFixtureBrightness, hasColor, fixtureColor, setFixtureColor } from './fixtureLevels'

const dimmer: Fixture = { id: 'd1', name: 'Front', channel: 1, universe: 0, type: 'dimmer' }
const rgb: Fixture = {
  id: 'p1', name: 'Par', channel: 10, universe: 0, type: 'dimmer',
  channels: [
    { id: 'r', role: 'red', label: 'Red', channel: 10, universe: 0, linked: true },
    { id: 'g', role: 'green', label: 'Green', channel: 11, universe: 0, linked: true },
    { id: 'b', role: 'blue', label: 'Blue', channel: 12, universe: 0, linked: true },
    { id: 'dim', role: 'dimmer', label: 'Dimmer', channel: 13, universe: 0, linked: false },
  ],
}
const levels = (map: Record<number, number>) => (_u: 0 | 1, ch: number) => map[ch] ?? 0

describe('fixture brightness', () => {
  it('reads and sets a single-channel fixture directly', () => {
    expect(fixtureBrightness(dimmer, levels({ 1: 120 }))).toBe(120)
    expect(setFixtureBrightness(dimmer, levels({}), 200)).toEqual([{ universe: 0, channel: 1, value: 200 }])
  })

  it('moves the linked channels and keeps their balance', () => {
    const read = levels({ 10: 200, 11: 100, 12: 0, 13: 255 })
    expect(fixtureBrightness(rgb, read)).toBe(200)
    expect(setFixtureBrightness(rgb, read, 100)).toEqual([
      { universe: 0, channel: 10, value: 100 },
      { universe: 0, channel: 11, value: 50 },
      { universe: 0, channel: 12, value: 0 },
    ])
  })

  it('brings every brightness channel up together from off', () => {
    expect(setFixtureBrightness(rgb, levels({}), 180)).toEqual([
      { universe: 0, channel: 10, value: 180 },
      { universe: 0, channel: 11, value: 180 },
      { universe: 0, channel: 12, value: 180 },
    ])
  })

  it('uses the dimmer channel when no channel is linked', () => {
    const unlinked: Fixture = { ...rgb, channels: rgb.channels!.map((c) => ({ ...c, linked: false })) }
    expect(setFixtureBrightness(unlinked, levels({ 13: 10 }), 255)).toEqual([{ universe: 0, channel: 13, value: 255 }])
  })
})

describe('fixture colour', () => {
  it('knows which fixtures have colour', () => {
    expect(hasColor(rgb)).toBe(true)
    expect(hasColor(dimmer)).toBe(false)
  })

  it('reads and sets colour on the colour channels only', () => {
    expect(fixtureColor(rgb, levels({ 10: 255 }))).toBe('#ff0000')
    expect(setFixtureColor(rgb, '#00ff80')).toEqual([
      { universe: 0, channel: 10, value: 0 },
      { universe: 0, channel: 11, value: 255 },
      { universe: 0, channel: 12, value: 128 },
    ])
  })
})
