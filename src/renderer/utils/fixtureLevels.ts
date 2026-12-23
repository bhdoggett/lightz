import type { Fixture, FixtureChannel } from '../../shared/types'
import { applyMasterGang, computeMasterValue } from './gangFader'
import { channelValuesToDisplayHex, isColorRole, pickerHexToChannelValues } from './colorSync'
import type { ChannelLevel } from './sceneValues'

type ReadChannel = (universe: 0 | 1, channel: number) => number

function channelValues(fixture: Fixture, read: ReadChannel): Record<string, number> {
  return Object.fromEntries((fixture.channels ?? []).map((c) => [c.id, read(c.universe, c.channel)]))
}

function toLevels(channels: FixtureChannel[], values: Record<string, number>): ChannelLevel[] {
  return channels
    .filter((c) => c.id in values)
    .map((c) => ({ universe: c.universe, channel: c.channel, value: values[c.id] }))
}

// The channels a fixture's brightness moves: its linked channels (the same
// ones its master fader on the board moves), else a dimmer channel, else all.
function brightnessChannels(fixture: Fixture): FixtureChannel[] {
  const channels = fixture.channels ?? []
  const linked = channels.filter((c) => c.linked)
  if (linked.length > 0) return linked
  const dimmer = channels.filter((c) => c.role === 'dimmer')
  return dimmer.length > 0 ? dimmer : channels
}

// A fixture's brightness, 0–255.
export function fixtureBrightness(fixture: Fixture, read: ReadChannel): number {
  if (!fixture.channels) return read(fixture.universe, fixture.channel)
  const channels = brightnessChannels(fixture)
  const values = channelValues(fixture, read)
  return computeMasterValue(channels.map((c) => ({ ...c, linked: true })), values)
}

// The channel levels that set a fixture's brightness to `level` (0–255). A
// multi-channel fixture keeps the balance between its channels, so its colour
// stays the same, as with its master fader on the board.
export function setFixtureBrightness(fixture: Fixture, read: ReadChannel, level: number): ChannelLevel[] {
  if (!fixture.channels) return [{ universe: fixture.universe, channel: fixture.channel, value: level }]
  const channels = brightnessChannels(fixture).map((c) => ({ ...c, linked: true }))
  const values = channelValues(fixture, read)
  const next = applyMasterGang(channels, values, level)
  const moved = Object.fromEntries(channels.map((c) => [c.id, next[c.id]]))
  return toLevels(fixture.channels, moved)
}

export function hasColor(fixture: Fixture): boolean {
  return !!fixture.channels?.some((c) => isColorRole(c.role) && c.role !== 'white' && c.role !== 'uv')
}

// The colour a fixture shows, as #rrggbb.
export function fixtureColor(fixture: Fixture, read: ReadChannel): string {
  return channelValuesToDisplayHex(fixture.channels ?? [], channelValues(fixture, read))
}

// The channel levels that make a fixture show `hex`. White and UV channels
// are left as they are.
export function setFixtureColor(fixture: Fixture, hex: string): ChannelLevel[] {
  if (!fixture.channels) return []
  return toLevels(fixture.channels, pickerHexToChannelValues(hex, fixture.channels))
}
