import type { Fixture, Scene } from '../../shared/types'

// The keys a fixture's values are stored under in a scene: the fixture id for
// a single-channel fixture, or each channel id for a multi-channel fixture.
export function sceneValueKeys(fixture: Fixture): string[] {
  return fixture.channels ? fixture.channels.map((c) => c.id) : [fixture.id]
}

// Returns the scenes that hold values for any of the given fixtures, with
// those values removed. Scenes that hold none are left out.
export function stripFixturesFromScenes(scenes: Scene[], fixtures: Fixture[]): Scene[] {
  const keys = new Set(fixtures.flatMap(sceneValueKeys))
  if (keys.size === 0) return []
  const changed: Scene[] = []
  for (const s of scenes) {
    if (!Object.keys(s.values).some((k) => keys.has(k))) continue
    changed.push({ ...s, values: Object.fromEntries(Object.entries(s.values).filter(([k]) => !keys.has(k))) })
  }
  return changed
}

// Reads the current level of every fixture on the Custom tab. Hidden fixtures
// are not part of any scene, so they are skipped.
export function captureSceneValues(
  fixtures: Fixture[],
  getChannel: (universe: 0 | 1, channel: number) => number,
): Record<string, number> {
  const values: Record<string, number> = {}
  for (const f of fixtures) {
    if (f.hidden) continue
    if (f.channels) {
      for (const ch of f.channels) values[ch.id] = getChannel(ch.universe, ch.channel)
    } else {
      values[f.id] = getChannel(f.universe, f.channel)
    }
  }
  return values
}

export interface ChannelLevel {
  universe: 0 | 1
  channel: number
  value: number
}

// Reads the current level of every channel the given fixtures use.
export function readFixtureLevels(
  fixtures: Fixture[],
  getChannel: (universe: 0 | 1, channel: number) => number,
): ChannelLevel[] {
  return fixtures.flatMap((f) => (f.channels ?? [f]).map((c) => ({
    universe: c.universe, channel: c.channel, value: getChannel(c.universe, c.channel),
  })))
}
