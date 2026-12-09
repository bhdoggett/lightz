import type { Fixture } from '../../shared/types'

export function getUsedChannels(fixtures: Fixture[], universe: 0 | 1, excludeId?: string): Set<number> {
  const used = new Set<number>()
  for (const f of fixtures) {
    if (f.id === excludeId) continue
    if (f.channels) {
      for (const c of f.channels) {
        if (c.universe === universe) used.add(c.channel)
      }
    } else if (f.universe === universe) {
      used.add(f.channel)
    }
  }
  return used
}

export interface ChannelOwner {
  fixtureId: string
  fixtureName: string
  channelLabel?: string
  /** The fixture was removed from the Custom tab and can be added back. */
  hidden?: boolean
}

/** Which saved fixture uses each channel of a universe, for labelling channel grids. */
export function getChannelOwners(fixtures: Fixture[], universe: 0 | 1, excludeId?: string): Map<number, ChannelOwner> {
  const owners = new Map<number, ChannelOwner>()
  for (const f of fixtures) {
    if (f.id === excludeId) continue
    if (f.channels) {
      for (const c of f.channels) {
        if (c.universe === universe) {
          owners.set(c.channel, { fixtureId: f.id, fixtureName: f.name, channelLabel: c.label || undefined, hidden: f.hidden || undefined })
        }
      }
    } else if (f.universe === universe) {
      owners.set(f.channel, { fixtureId: f.id, fixtureName: f.name, hidden: f.hidden || undefined })
    }
  }
  return owners
}

/** Tooltip for a channel that a saved fixture already uses. */
export function describeOwner(ch: number, owner: ChannelOwner): string {
  const label = owner.channelLabel ? ` (${owner.channelLabel})` : ''
  const state = owner.hidden ? 'removed from Custom, click to add back' : 'in use'
  return `Channel ${ch}: ${owner.fixtureName}${label}, ${state}`
}

export function isStartChannelAvailable(start: number, count: number, used: Set<number>): boolean {
  if (start + count - 1 > 512) return false
  for (let c = start; c < start + count; c++) {
    if (used.has(c)) return false
  }
  return true
}

export function describeConflict(start: number, count: number, used: Set<number>): string {
  if (start + count - 1 > 512) return 'Not enough channels available before 512'
  for (let c = start; c < start + count; c++) {
    if (used.has(c)) return `Channel ${c} is already in use.`
  }
  return ''
}
