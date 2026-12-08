import { describe, it, expect } from 'vitest'
import { getUsedChannels, getChannelOwners, describeOwner, isStartChannelAvailable, describeConflict } from './fixtureChannelAvailability'
import type { Fixture } from '../../shared/types'

const singleChannelFixture = (id: string, channel: number, universe: 0 | 1 = 0): Fixture => ({
  id, name: id, channel, universe, type: 'dimmer',
})

const multiChannelFixture = (id: string, startChannel: number, count: number, universe: 0 | 1 = 0): Fixture => ({
  id, name: id, channel: startChannel, universe, type: 'dimmer',
  channels: Array.from({ length: count }, (_, i) => ({
    id: `${id}-ch${i}`, role: 'other', label: `Ch${i}`, linked: false,
    channel: startChannel + i, universe,
  })),
})

describe('getUsedChannels', () => {
  it('includes the primary channel of a legacy single-channel fixture', () => {
    const used = getUsedChannels([singleChannelFixture('a', 5)], 0)
    expect(used.has(5)).toBe(true)
  })

  it('expands all channels of a multi-channel fixture', () => {
    const used = getUsedChannels([multiChannelFixture('a', 10, 4)], 0)
    expect([...used].sort((x, y) => x - y)).toEqual([10, 11, 12, 13])
  })

  it('ignores fixtures on a different universe', () => {
    const used = getUsedChannels([singleChannelFixture('a', 5, 1)], 0)
    expect(used.has(5)).toBe(false)
  })

  it('excludes the fixture matching excludeId', () => {
    const used = getUsedChannels([multiChannelFixture('a', 10, 4)], 0, 'a')
    expect(used.size).toBe(0)
  })
})

describe('isStartChannelAvailable', () => {
  it('is true when the full range is free', () => {
    const used = new Set([1, 2, 3])
    expect(isStartChannelAvailable(10, 4, used)).toBe(true)
  })

  it('is false when any channel in the range is used', () => {
    const used = new Set([12])
    expect(isStartChannelAvailable(10, 4, used)).toBe(false)
  })

  it('is false when the range runs past channel 512', () => {
    const used = new Set<number>()
    expect(isStartChannelAvailable(510, 4, used)).toBe(false)
  })

  it('is true for a single-channel range on a free channel', () => {
    const used = new Set([1, 2, 3])
    expect(isStartChannelAvailable(4, 1, used)).toBe(true)
  })
})

describe('describeConflict', () => {
  it('reports the first used channel in the range', () => {
    const used = new Set([12])
    expect(describeConflict(10, 4, used)).toBe('Channel 12 is already in use.')
  })

  it('reports overflow past channel 512', () => {
    const used = new Set<number>()
    expect(describeConflict(510, 4, used)).toBe('Not enough channels available before 512')
  })

  it('returns empty string when the range is fully available', () => {
    const used = new Set([1, 2, 3])
    expect(describeConflict(10, 4, used)).toBe('')
  })
})

describe('getChannelOwners', () => {
  const fixtures: Fixture[] = [
    { id: 'a', name: 'Key', channel: 1, universe: 0, type: 'dimmer' },
    {
      id: 'b', name: 'Wash', channel: 10, universe: 0, type: 'dimmer',
      channels: [
        { id: 'c1', role: 'red', label: 'Red', channel: 10, universe: 0, linked: true },
        { id: 'c2', role: 'green', label: '', channel: 11, universe: 0, linked: true },
      ],
    },
    { id: 'c', name: 'Other universe', channel: 1, universe: 1, type: 'dimmer' },
  ]

  it('maps each used channel in the universe to its fixture', () => {
    const owners = getChannelOwners(fixtures, 0)
    expect(owners.get(1)).toEqual({ fixtureId: 'a', fixtureName: 'Key' })
    expect(owners.get(10)).toEqual({ fixtureId: 'b', fixtureName: 'Wash', channelLabel: 'Red' })
    expect(owners.get(11)).toEqual({ fixtureId: 'b', fixtureName: 'Wash', channelLabel: undefined })
    expect(owners.size).toBe(3)
  })

  it('skips the excluded fixture', () => {
    expect(getChannelOwners(fixtures, 0, 'b').has(10)).toBe(false)
  })

  it('describes an owned channel for a tooltip', () => {
    expect(describeOwner(10, { fixtureId: 'b', fixtureName: 'Wash', channelLabel: 'Red' })).toBe('Channel 10: Wash (Red), in use')
    expect(describeOwner(1, { fixtureId: 'a', fixtureName: 'Key' })).toBe('Channel 1: Key, in use')
    expect(describeOwner(1, { fixtureId: 'a', fixtureName: 'Key', hidden: true })).toBe('Channel 1: Key, removed from Custom, click to add back')
  })
})
