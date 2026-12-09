import { describe, it, expect } from 'vitest'
import type { Fixture, Scene } from '../../shared/types'
import { captureSceneValues, readFixtureLevels, stripFixturesFromScenes } from './sceneValues'

const dimmer: Fixture = { id: 'd1', name: 'Front', channel: 1, universe: 0, type: 'dimmer' }
const par: Fixture = {
  id: 'p1', name: 'Par', channel: 10, universe: 0, type: 'dimmer',
  channels: [
    { id: 'p1-r', role: 'red', label: 'Red', channel: 10, universe: 0, linked: false },
    { id: 'p1-g', role: 'green', label: 'Green', channel: 11, universe: 0, linked: false },
  ],
} as Fixture
const other: Fixture = { id: 'd2', name: 'Back', channel: 2, universe: 0, type: 'dimmer' }

const scene = (id: string, values: Record<string, number>): Scene => ({ id, name: id, fadeDuration: 0, values })

describe('stripFixturesFromScenes', () => {
  it('removes single- and multi-channel values and leaves the rest', () => {
    const scenes = [scene('a', { d1: 255, 'p1-r': 10, 'p1-g': 20, d2: 5 }), scene('b', { d2: 7 })]
    expect(stripFixturesFromScenes(scenes, [dimmer, par])).toEqual([scene('a', { d2: 5 })])
  })

  it('returns nothing when no fixtures are given', () => {
    expect(stripFixturesFromScenes([scene('a', { d1: 1 })], [])).toEqual([])
  })
})

describe('captureSceneValues', () => {
  it('skips hidden fixtures', () => {
    const levels: Record<string, number> = { '0-1': 100, '0-2': 50, '0-10': 1, '0-11': 2 }
    const get = (u: 0 | 1, ch: number) => levels[`${u}-${ch}`] ?? 0
    expect(captureSceneValues([dimmer, { ...par, hidden: true }, other], get)).toEqual({ d1: 100, d2: 50 })
  })
})

describe('readFixtureLevels', () => {
  it('reads every channel of single- and multi-channel fixtures', () => {
    const get = (_u: 0 | 1, ch: number) => ch * 2
    expect(readFixtureLevels([dimmer, par], get)).toEqual([
      { universe: 0, channel: 1, value: 2 },
      { universe: 0, channel: 10, value: 20 },
      { universe: 0, channel: 11, value: 22 },
    ])
  })
})
