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

// A fixture's colour balance: each brightness channel as a share (0–1) of the
// highest one. Null when the fixture is off, since off has no balance.
export function brightnessRatios(fixture: Fixture, read: ReadChannel): Record<string, number> | null {
  if (!fixture.channels) return null
  const channels = brightnessChannels(fixture)
  const values = channelValues(fixture, read)
  const max = Math.max(0, ...channels.map((c) => values[c.id] ?? 0))
  if (max === 0) return null
  return Object.fromEntries(channels.map((c) => [c.id, (values[c.id] ?? 0) / max]))
}

// The channel levels that set a fixture's brightness to `level` (0–255). A
// multi-channel fixture keeps the balance between its channels, so its colour
// stays the same, as with its master fader on the board. A fixture that is
// off has no balance of its own, so it uses `remembered` (the balance it had
// before it went off) or, without one, brings every channel up evenly.
export function setFixtureBrightness(
  fixture: Fixture,
  read: ReadChannel,
  level: number,
  remembered?: Record<string, number> | null,
): ChannelLevel[] {
  if (!fixture.channels) return [{ universe: fixture.universe, channel: fixture.channel, value: level }]
  const channels = brightnessChannels(fixture)
  const ratios = brightnessRatios(fixture, read) ?? remembered ?? null
  const moved = Object.fromEntries(channels.map((c) => [
    c.id,
    Math.min(255, Math.max(0, Math.round(level * (ratios ? ratios[c.id] ?? 0 : 1)))),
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
