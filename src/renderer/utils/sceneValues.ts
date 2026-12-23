import type { Fixture, Group, GroupState, Scene } from '../../shared/types'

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

// The group fader levels after a scene loads. Groups the scene sets take the
// scene's level; groups it leaves out keep the level they had.
export function groupStatesAfterScene(
  groups: Group[],
  scene: Scene,
  current: Record<string, GroupState>,
): Record<string, GroupState> {
  const next: Record<string, GroupState> = {}
  for (const g of groups) {
    next[g.id] = scene.groupStates?.[g.id] ?? current[g.id] ?? { fader: 100 }
  }
  return next
}

export interface SceneChanges {
  // Names of fixtures whose live level differs from the scene.
  fixtures: string[]
  // Names of groups the scene sets whose fader differs from the scene.
  groups: string[]
}

// What differs between the lights as they are now and the given scene. Only
// what the scene stores is compared: a fixture or group it leaves out is
// never a change.
export function sceneChanges(
  scene: Scene,
  fixtures: Fixture[],
  groups: Group[],
  getChannel: (universe: 0 | 1, channel: number) => number,
  groupStates: Record<string, GroupState>,
): SceneChanges {
  const changedFixtures: string[] = []
  for (const f of fixtures) {
    if (f.hidden) continue
    const channels = f.channels ?? [{ id: f.id, universe: f.universe, channel: f.channel }]
    const differs = channels.some((c) =>
      c.id in scene.values && scene.values[c.id] !== getChannel(c.universe, c.channel))
    if (differs) changedFixtures.push(f.name)
  }
  const changedGroups = groups
    .filter((g) => {
      const saved = scene.groupStates?.[g.id]
      return saved !== undefined && saved.fader !== (groupStates[g.id]?.fader ?? 100)
    })
    .map((g) => g.name)
  return { fixtures: changedFixtures, groups: changedGroups }
}
