import type { Fixture, FixtureChannel } from '../../shared/types'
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

// A fixture's brightness, 0–255: its highest brightness channel, the same
// level its master fader on the board shows.
export function fixtureBrightness(fixture: Fixture, read: ReadChannel): number {
  if (!fixture.channels) return read(fixture.universe, fixture.channel)
  return Math.max(0, ...brightnessChannels(fixture).map((c) => read(c.universe, c.channel)))
}

// The channel levels that set a fixture's brightness to `level` (0–255). A
// multi-channel fixture keeps the balance between its channels, so its colour
// stays the same, as with its master fader on the board. From all-off, every
// brightness channel goes to `level`.
export function setFixtureBrightness(fixture: Fixture, read: ReadChannel, level: number): ChannelLevel[] {
  if (!fixture.channels) return [{ universe: fixture.universe, channel: fixture.channel, value: level }]
  const channels = brightnessChannels(fixture)
  const values = channelValues(fixture, read)
  const max = Math.max(0, ...channels.map((c) => values[c.id] ?? 0))
  const moved = Object.fromEntries(channels.map((c) => [
    c.id,
    max === 0 ? level : Math.min(255, Math.max(0, Math.round(level * (values[c.id] ?? 0) / max))),
  ]))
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
