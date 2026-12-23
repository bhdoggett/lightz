import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { ScenesStrip } from '../components/ScenesStrip'
import { FixtureFader } from '../components/FixtureFader'
import { GroupStrip } from '../components/GroupStrip'
import { GroupCard } from '../components/GroupCard'
import { GroupEditor } from '../components/GroupEditor'
import { Modal } from '../components/Modal'
import { AddSingleChannelFixturesModal } from '../components/AddSingleChannelFixturesModal'
import { MultiFixtureFader } from '../components/MultiFixtureFader'
import { CreateFixtureModal } from '../components/CreateFixtureModal'
import { AddMenuModal } from '../components/AddMenuModal'
import { AddMultiChannelFixturesModal } from '../components/AddMultiChannelFixturesModal'
import { UndoToast } from '../components/UndoToast'
import { LiveView } from './LiveView'
import { useApi } from '../api/context'
import { useDragReorder } from '../hooks/useDragReorder'
import { captureSceneValues, readFixtureLevels, stripFixturesFromScenes, groupStatesAfterScene, sceneChanges } from '../utils/sceneValues'
import type { ChannelLevel } from '../utils/sceneValues'
import type { Fixture, Scene, Group, GroupState, GroupChannelOverride, FixtureTemplate } from '../../shared/types'
import styles from './MainView.module.css'

type Tab = 'custom' | 'full'

interface Props {
  fixtures: Fixture[]
  scenes: Scene[]
  groups: Group[]
  onScenesChange: (scenes: Scene[]) => void
  onFixturesChange: (fixtures: Fixture[]) => void
  onGroupsChange: (groups: Group[]) => void
  currentShowName?: string | null
  onSave?: () => void
  getChannel: (universe: 0 | 1, channel: number) => number
  setChannel: (universe: 0 | 1, channel: number, value: number) => void
  applyScene: (values: Record<string, number>, fixtures: Fixture[]) => void
  onOverrideMapChange?: (map: Record<string, GroupChannelOverride>) => void
  fixtureSectionOrder?: string[]
  onSectionReorder: (ids: string[]) => void
  companionPort: number
}

export function deriveSectionOrder(
  stored: string[] | undefined,
  fixtures: Fixture[],
  groups: Group[]
): string[] {
  const groupedFixtureIds = new Set(groups.flatMap((g) => g.fixtureIds))
  const allSectionIds = new Set([
    ...groups.map((g) => g.id),
    ...fixtures.filter((f) => !groupedFixtureIds.has(f.id)).map((f) => f.id),
  ])
  if (!stored) {
    const ungrouped = fixtures
      .filter((f) => !groupedFixtureIds.has(f.id))
      .sort((a, b) => a.channel - b.channel)
      .map((f) => f.id)
    return [...groups.map((g) => g.id), ...ungrouped]
  }
  const known = stored.filter((id) => allSectionIds.has(id))
  const missing = [...allSectionIds].filter((id) => !stored.includes(id))
  return [...known, ...missing]
}

export type ChannelRenameAction =
  | { kind: 'none' }
  | { kind: 'delete'; id: string }
  | { kind: 'save'; fixture: Fixture }

// Full tab rename. On a multi-channel fixture's channel it edits only that
// channel's label, so it never puts a second fixture on the channel. On any
// other channel the name is a single-channel fixture's name: naming creates
// or renames it, and clearing the name deletes it.
export function planChannelRename(
  fixtures: Fixture[],
  universe: 0 | 1,
  channel: number,
  name: string,
): ChannelRenameAction {
  const isThisChannel = (c: { universe: 0 | 1; channel: number }) => c.universe === universe && c.channel === channel
  const multi = fixtures.find((f) => f.channels?.some(isThisChannel))
  if (multi) {
    return {
      kind: 'save',
      fixture: { ...multi, channels: multi.channels!.map((c) => isThisChannel(c) ? { ...c, label: name } : c) },
    }
  }
  const existing = fixtures.find((f) => !f.channels && isThisChannel(f))
  if (!name) return existing ? { kind: 'delete', id: existing.id } : { kind: 'none' }
  return {
    kind: 'save',
    fixture: existing
      ? { ...existing, name }
      : { id: crypto.randomUUID(), name, channel, universe, type: 'dimmer' },
  }
}

export interface SelectionState {
  selected: Set<string>
  lastClickedId: string | null
}

export function computeClickSelection(
  state: SelectionState,
  clickedId: string,
  sectionOrder: string[],
  modifiers: { cmd: boolean; shift: boolean }
): SelectionState {
  if (modifiers.shift) {
    const anchor = state.lastClickedId ?? clickedId
    const anchorIndex = sectionOrder.indexOf(anchor)
    const clickedIndex = sectionOrder.indexOf(clickedId)
    if (anchorIndex === -1 || clickedIndex === -1) {
      return { selected: new Set([clickedId]), lastClickedId: clickedId }
    }
    const [start, end] = anchorIndex <= clickedIndex
      ? [anchorIndex, clickedIndex]
      : [clickedIndex, anchorIndex]
    return {
      selected: new Set(sectionOrder.slice(start, end + 1)),
      lastClickedId: state.lastClickedId ?? clickedId,
    }
  }
  if (modifiers.cmd) {
    const next = new Set(state.selected)
    if (next.has(clickedId)) next.delete(clickedId)
    else next.add(clickedId)
    return { selected: next, lastClickedId: clickedId }
  }
  if (state.selected.has(clickedId) && state.selected.size === 1) {
    return { selected: new Set(), lastClickedId: clickedId }
  }
  return { selected: new Set([clickedId]), lastClickedId: clickedId }
}

export interface RemovalPlan {
  /** Fixtures to remove from the Custom tab. */
  fixtureIds: string[]
  /** Groups to remove. Their fixtures are kept and return to the board. */
  groupIds: string[]
}

// Removing a group never removes what is in it: selected groups are
// ungrouped, and only individually selected fixtures leave the Custom tab.
export function computeRemovalPlan(
  selectedIds: Set<string>,
  fixtures: Fixture[],
  groups: Group[]
): RemovalPlan {
  const fixtureIds: string[] = []
  const groupIds: string[] = []
  for (const id of selectedIds) {
    if (groups.some((g) => g.id === id)) groupIds.push(id)
    else if (fixtures.some((f) => f.id === id)) fixtureIds.push(id)
  }
  return { fixtureIds, groupIds }
}

// Section order after removing groups: each removed group's fixtures take
// the group's place, in the group's order.
export function orderAfterUngroup(order: string[], removedGroups: Group[]): string[] {
  const byId = new Map(removedGroups.map((g) => [g.id, g]))
  return order.flatMap((id) => byId.get(id)?.fixtureIds ?? [id])
}

// "Ungrouped 1 group, removed 2 fixtures" (done) or "Ungroup 1 group, remove
// 2 fixtures" (about to happen, for the Remove button's tooltip).
export function describeRemoval(fixtureCount: number, groupCount: number, tense: 'done' | 'todo' = 'done'): string {
  const [ungroup, del] = tense === 'done' ? ['ungrouped', 'removed'] : ['ungroup', 'remove']
  const parts: string[] = []
  if (groupCount > 0) parts.push(`${ungroup} ${groupCount} group${groupCount === 1 ? '' : 's'}`)
  if (fixtureCount > 0) parts.push(`${del} ${fixtureCount} fixture${fixtureCount === 1 ? '' : 's'}`)
  const text = parts.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

interface UndoEntry {
  message: string
  fixtures: Fixture[]
  groups: Group[]
  order: string[]
  scenes: Scene[]
  // Levels of the removed fixtures' channels before they were set to 0.
  levels?: ChannelLevel[]
}

// Places id at the given index within ids, removing any prior occurrence
// first. Omitting index appends to the end. Used for both positioning a
// fixture within a group's fixtureIds and inserting one into the top-level
// section order.
export function insertAt(ids: string[], id: string, index?: number): string[] {
  const without = ids.filter((existing) => existing !== id)
  const at = index === undefined ? without.length : Math.min(Math.max(index, 0), without.length)
  return [...without.slice(0, at), id, ...without.slice(at)]
}

export function MainView({
  fixtures, scenes, groups,
  onScenesChange, onFixturesChange, onGroupsChange,
  getChannel, setChannel: setLocal, applyScene, onOverrideMapChange,
  fixtureSectionOrder: storedOrder,
  onSectionReorder,
  companionPort,
}: Props) {
  const api = useApi()
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('custom')
  const [groupStates, setGroupStates] = useState<Record<string, GroupState>>({})
  const [addingFixtures, setAddingFixtures] = useState(false)
  const [addingMultiChannelFixtures, setAddingMultiChannelFixtures] = useState(false)
  const [editingFixture, setEditingFixture] = useState<Fixture | null>(null)
  const [fixtureTemplates, setFixtureTemplates] = useState<FixtureTemplate[]>(() => [])
  const [editingGroupId, setEditingGroupId] = useState<string | 'new' | null>(null)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selection, setSelection] = useState<SelectionState>({ selected: new Set(), lastClickedId: null })

  const [sceneSaveTrigger, setSceneSaveTrigger] = useState(0)
  const [sceneEditTrigger, setSceneEditTrigger] = useState(0)
  const [sceneUpdateTrigger, setSceneUpdateTrigger] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement || (active as HTMLElement)?.isContentEditable) return
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key === 'f') { e.preventDefault(); setTab('full') }
      else if (e.key === 'c') { e.preventDefault(); setTab('custom') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    api.onMenuViewFull(() => setTab('full'))
    api.onMenuViewCustom(() => setTab('custom'))
    api.onMenuAddChannels(() => { setTab('custom'); setAddingFixtures(true) })
    api.onMenuAddFixture(() => { setTab('custom'); setAddingMultiChannelFixtures(true) })
    api.onMenuAddScene(() => {
      setTab('custom')
      setSectionsCollapsed((prev) => ({ ...prev, scenes: false }))
      setSceneSaveTrigger((n) => n + 1)
    })
    api.onMenuAddGroup(() => { setTab('custom'); setEditingGroupId('new') })
  }, [])

  // Sync UI when Companion activates a scene externally
  useEffect(() => {
    api.onSceneActivated((sceneId) => {
      const scene = scenes.find((s) => s.id === sceneId)
      if (!scene) return
      setActiveSceneId(sceneId)
      applyScene(scene.values, fixtures)
      setGroupStates((prev) => groupStatesAfterScene(groups, scene, prev))
    })
  }, [scenes, fixtures, groups, applyScene])

  useEffect(() => {
    api.getConfig().then((cfg) => {
      setFixtureTemplates(cfg.fixtureTemplates ?? [])
    })
  }, [])

  // Initialise runtime state for any new group
  useEffect(() => {
    setGroupStates((prev) => {
      const next = { ...prev }
      for (const g of groups) {
        if (!next[g.id]) next[g.id] = { fader: 100 }
      }
      return next
    })
  }, [groups])

  // Build and push override map whenever groups or group states change
  const overrideMap = useMemo(() => {
    const map: Record<string, GroupChannelOverride> = {}
    for (const group of groups) {
      const state = groupStates[group.id] ?? { fader: 100 }
      const channelOverride: GroupChannelOverride = { kind: 'percent', multiplier: state.fader / 100 }
      for (const fixtureId of group.fixtureIds) {
        const fixture = fixtures.find((f) => f.id === fixtureId)
        if (!fixture) continue
        if (fixture.channels) {
          for (const ch of fixture.channels.filter((c) => c.linked)) {
            map[`${ch.universe}-${ch.channel}`] = channelOverride
          }
        } else {
          map[`${fixture.universe}-${fixture.channel}`] = channelOverride
        }
      }
    }
    return map
  }, [groups, groupStates, fixtures])

  useEffect(() => {
    api.setGroupOverrides(overrideMap)
    onOverrideMapChange?.(overrideMap)
  }, [overrideMap, api, onOverrideMapChange])

  const handleStateChange = useCallback((groupId: string, state: GroupState) => {
    setGroupStates((prev) => ({ ...prev, [groupId]: state }))
  }, [])

  const handleSaveGroup = useCallback(async (group: Group) => {
    const updated = await api.saveGroup(group)
    if (updated) onGroupsChange(updated)
  }, [api, onGroupsChange])

  const toggleEditMode = useCallback(() => {
    setEditMode((v) => !v)
    setSelection({ selected: new Set(), lastClickedId: null })
  }, [])

  const handleAllOff = useCallback(() => {
    for (const u of [0, 1] as const) {
      for (let ch = 1; ch <= 512; ch++) {
        setLocal(u, ch, 0)
        api.setChannel({ universe: u, channel: ch, value: 0 })
      }
    }
    setGroupStates((prev) => {
      const reset: Record<string, GroupState> = {}
      for (const id of Object.keys(prev)) reset[id] = { fader: 100 }
      return reset
    })
    setActiveSceneId(null)
  }, [api, setLocal])

  const allOffRef = useRef(handleAllOff)
  allOffRef.current = handleAllOff
  useEffect(() => {
    api.onMenuAllOff(() => allOffRef.current())
  }, [])

  const handleGroupReorder = useCallback(async (reordered: Group[]) => {
    await api.reorderGroups(reordered.map((g) => g.id))
    onGroupsChange(reordered)
  }, [api, onGroupsChange])

  const setGroupChannels = useCallback((groupId: string, value: number) => {
    const group = groups.find((g) => g.id === groupId)
    if (!group) return
    for (const fixtureId of group.fixtureIds) {
      const fixture = fixtures.find((f) => f.id === fixtureId)
      if (!fixture) continue
      if (fixture.channels) {
        for (const ch of fixture.channels.filter((c) => c.linked)) {
          setLocal(ch.universe, ch.channel, value)
          api.setChannel({ universe: ch.universe, channel: ch.channel, value })
        }
      } else {
        setLocal(fixture.universe, fixture.channel, value)
        api.setChannel({ universe: fixture.universe, channel: fixture.channel, value })
      }
    }
  }, [groups, fixtures, api, setLocal])

  const handleSetChannel = useCallback((fixture: Fixture, value: number) => {
    setLocal(fixture.universe, fixture.channel, value)
    api.setChannel({ universe: fixture.universe, channel: fixture.channel, value })
  }, [api, setLocal])

  const handleMultiFixtureChange = useCallback((fixture: Fixture, newValues: Record<string, number>) => {
    for (const [id, value] of Object.entries(newValues)) {
      const ch = fixture.channels?.find((c) => c.id === id)
      if (!ch) continue
      setLocal(ch.universe, ch.channel, value)
      api.setChannel({ universe: ch.universe, channel: ch.channel, value })
    }
  }, [api, setLocal])

  const handleEditFixture = useCallback(async (fixture: Fixture) => {
    const saved = await api.updateFixture(fixture)
    onFixturesChange(fixtures.map((f) => f.id === saved.id ? saved : f))
    setEditingFixture(null)
  }, [fixtures, api, onFixturesChange])

  // Brings fixtures removed from the Custom tab back, with their name and id.
  const restoreFixtures = useCallback(async (ids: string[]): Promise<Fixture[]> => {
    const restored = await Promise.all(
      fixtures.filter((f) => ids.includes(f.id)).map((f) => api.updateFixture({ ...f, hidden: false }))
    )
    return fixtures.map((f) => restored.find((r) => r.id === f.id) ?? f)
  }, [fixtures, api])

  const handleCreateFixtures = useCallback(async (newFixtures: Fixture[], restoreIds: string[] = []) => {
    const base = await restoreFixtures(restoreIds)
    const saved = await Promise.all(newFixtures.map((f) => api.updateFixture(f)))
    onFixturesChange([...base, ...saved])
    setAddingMultiChannelFixtures(false)
  }, [restoreFixtures, api, onFixturesChange])

  const handleSaveTemplate = useCallback(async (template: FixtureTemplate) => {
    const updated = await api.saveFixtureTemplate(template)
    setFixtureTemplates(updated)
  }, [])

  const handleDeleteTemplate = useCallback(async (id: string) => {
    const updated = await api.deleteFixtureTemplate(id)
    setFixtureTemplates(updated)
  }, [])

  const handleActivate = useCallback(async (id: string) => {
    const scene = scenes.find((s) => s.id === id)
    if (!scene) return
    setActiveSceneId(id)
    applyScene(scene.values, fixtures)
    setGroupStates((prev) => groupStatesAfterScene(groups, scene, prev))
    await api.loadScene(id)
  }, [scenes, fixtures, groups, api, applyScene])

  const handleSave = useCallback(async (name: string, fadeDuration: number, groupStates: Record<string, GroupState>) => {
    const values = captureSceneValues(fixtures, getChannel)
    const saved = await api.saveScene({ name, fadeDuration, values, groupStates })
    if (!saved) return
    onScenesChange([...scenes, saved])
    setActiveSceneId(saved.id)
  }, [fixtures, scenes, api, getChannel, onScenesChange])

  // Edit Scene changes only the name, fade and included groups. The scene's
  // fixture values are written only by Save Scene (handleSaveSceneValues).
  const handleSceneUpdate = useCallback(async (id: string, name: string, fadeDuration: number, groupStates: Record<string, GroupState>) => {
    const updated = await api.updateScene({ id, name, fadeDuration, groupStates })
    if (!updated) return
    onScenesChange(scenes.map((s) => s.id === id ? updated : s))
    if (activeSceneId === id) setActiveSceneId(updated.id)
  }, [scenes, api, onScenesChange, activeSceneId])

  const saveActiveSceneValues = useCallback(async (scene: Scene) => {
    const values = captureSceneValues(fixtures, getChannel)
    const included = scene.groupStates
    const refreshed = included
      ? Object.fromEntries(Object.keys(included).map((id) => [id, groupStates[id] ?? included[id]]))
      : undefined
    const updated = await api.updateScene({ id: scene.id, name: scene.name, fadeDuration: scene.fadeDuration, values, groupStates: refreshed })
    if (updated) onScenesChange(scenes.map((s) => s.id === scene.id ? updated : s))
  }, [scenes, fixtures, getChannel, groupStates, api, onScenesChange])

  const handleSaveSceneValues = useCallback(async () => {
    if (!activeSceneId) return
    const scene = scenes.find((s) => s.id === activeSceneId)
    if (!scene) return
    await saveActiveSceneValues(scene)
  }, [activeSceneId, scenes, saveActiveSceneValues])

  const activeSceneChanges = useMemo(() => {
    const scene = scenes.find((s) => s.id === activeSceneId)
    return scene ? sceneChanges(scene, fixtures, groups, getChannel, groupStates) : null
  }, [scenes, activeSceneId, fixtures, groups, getChannel, groupStates])
  const activeSceneName = scenes.find((s) => s.id === activeSceneId)?.name
  const activeSceneModified = !!activeSceneChanges
    && (activeSceneChanges.fixtures.length > 0 || activeSceneChanges.groups.length > 0)

  const saveSceneRef = useRef(handleSaveSceneValues)
  saveSceneRef.current = handleSaveSceneValues
  useEffect(() => {
    api.onMenuSaveScene(() => saveSceneRef.current())
  }, [])

  const handleSceneDelete = useCallback(async (id: string) => {
    await api.deleteScene(id)
    onScenesChange(scenes.filter((s) => s.id !== id))
    setActiveSceneId(null)
  }, [scenes, api, onScenesChange])

  const handleSceneReorder = useCallback(async (reordered: Scene[]) => {
    await api.reorderScenes(reordered.map((s) => s.id))
    onScenesChange(reordered)
  }, [api, onScenesChange])

  const handleAddSingleChannelFixtures = useCallback(async (toAdd: Fixture[], restoreIds: string[] = []) => {
    const base = await restoreFixtures(restoreIds)
    const added = await Promise.all(toAdd.map((f) => api.updateFixture(f)))
    onFixturesChange([...base, ...added])
    setAddingFixtures(false)
  }, [restoreFixtures, api, onFixturesChange])

  // An empty name keeps the old one; deleting is an explicit menu action.
  const handleFixtureRename = useCallback(async (fixture: Fixture, name: string) => {
    if (!name || name === fixture.name) return
    const updated = await api.updateFixture({ ...fixture, name })
    onFixturesChange(fixtures.map((f) => f.id === updated.id ? updated : f))
  }, [fixtures, api, onFixturesChange])

  const getFixtureGroupColor = useCallback((fixtureId: string): string | undefined => {
    return groups.find((g) => g.fixtureIds.includes(fixtureId))?.color
  }, [groups])

  const getFixtureGroupMultiplier = useCallback((fixtureId: string): number | undefined => {
    const group = groups.find((g) => g.fixtureIds.includes(fixtureId))
    if (!group) return undefined
    const state = groupStates[group.id]
    if (!state) return undefined
    return state.fader / 100
  }, [groups, groupStates])

  const [fixturesHorizontal, setFixturesHorizontal] = useState(false)
  const [sectionsCollapsed, setSectionsCollapsed] = useState<Record<string, boolean>>({ scenes: false, groups: false })
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())
  const [collapsedMultiFixtures, setCollapsedMultiFixtures] = useState<Set<string>>(new Set())
  const toggleSection = (key: string) => setSectionsCollapsed((prev) => ({ ...prev, [key]: !prev[key] }))

  // Fixtures shown on the Custom tab. Hidden ones keep their name and
  // channels (the Full tab still shows them) and can be added back.
  const customFixtures = useMemo(() => fixtures.filter((f) => !f.hidden), [fixtures])

  // Derived unified section order (groups + ungrouped fixtures)
  const sectionOrder = useMemo(
    () => deriveSectionOrder(storedOrder, customFixtures, groups),
    [storedOrder, customFixtures, groups]
  )

  const handleItemSelect = useCallback((id: string, e: React.MouseEvent) => {
    setSelection((prev) => computeClickSelection(prev, id, sectionOrder, {
      cmd: e.metaKey || e.ctrlKey,
      shift: e.shiftKey,
    }))
  }, [sectionOrder])

  const sectionItems = useMemo(() => {
    return sectionOrder.map((id) => {
      const group = groups.find((g) => g.id === id)
      if (group) return { id, kind: 'group' as const, group }
      const fixture = customFixtures.find((f) => f.id === id)
      if (fixture) return { id, kind: 'fixture' as const, fixture }
      return null
    }).filter((item): item is NonNullable<typeof item> => item !== null)
  }, [sectionOrder, groups, customFixtures])

  const handleExpandAll = useCallback(() => {
    setCollapsedGroups(new Set())
    setCollapsedMultiFixtures(new Set())
  }, [])

  const handleCollapseAll = useCallback(() => {
    const groupIds = new Set<string>()
    const multiFixtureIds = new Set<string>()
    for (const item of sectionItems) {
      if (item.kind === 'group') {
        groupIds.add(item.group.id)
        for (const fixtureId of item.group.fixtureIds) {
          const fixture = fixtures.find((f) => f.id === fixtureId)
          if (fixture?.channels) multiFixtureIds.add(fixture.id)
        }
      } else if (item.kind === 'fixture' && item.fixture.channels) {
        multiFixtureIds.add(item.fixture.id)
      }
    }
    setCollapsedGroups(groupIds)
    setCollapsedMultiFixtures(multiFixtureIds)
  }, [sectionItems, fixtures])

  const toggleMultiFixtureExpand = useCallback((fixtureId: string, isExpanded: boolean) => {
    setCollapsedMultiFixtures((prev) => {
      const next = new Set(prev)
      if (isExpanded) next.delete(fixtureId)
      else next.add(fixtureId)
      return next
    })
  }, [])

  const handleSectionReorder = useCallback(async (reordered: typeof sectionItems) => {
    const ids = reordered.map((item) => item.id)
    onSectionReorder(ids)
    await api.reorderFixtureSection(ids)
  }, [api, onSectionReorder])

  const handleDropFixtureOnGroup = useCallback(async (groupId: string, fixtureId: string, index?: number) => {
    const targetGroup = groups.find((g) => g.id === groupId)
    if (!targetGroup) return
    // api.saveGroup already strips fixtureId from any other group's fixtureIds,
    // so this only needs to place it correctly within the target group.
    const fixtureIds = insertAt(targetGroup.fixtureIds, fixtureId, index)
    await handleSaveGroup({ ...targetGroup, fixtureIds })
  }, [groups, handleSaveGroup])

  const handleReorderGroupFixtures = useCallback(async (groupId: string, fixtureIds: string[]) => {
    const group = groups.find((g) => g.id === groupId)
    if (!group) return
    await handleSaveGroup({ ...group, fixtureIds })
  }, [groups, handleSaveGroup])

  const { dragId, insertIndex, containerProps, itemProps } = useDragReorder(sectionItems, handleSectionReorder)

  // A fixture dragged out of an expanded group and dropped directly on the
  // fixtures container (not onto another group) isn't part of sectionItems,
  // so the hook's own onDrop no-ops for it — handle that case by ungrouping
  // the fixture and inserting it into the top-level order at the drop spot.
  const handleContainerDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    const sourceId = e.dataTransfer.getData('text/plain')
    const dropIndex = insertIndex
    const isTopLevel = sectionItems.some((item) => item.id === sourceId)
    containerProps.onDrop(e)
    if (!sourceId || isTopLevel || dropIndex === null) return
    const sourceGroup = groups.find((g) => g.fixtureIds.includes(sourceId))
    if (!sourceGroup) return
    handleSaveGroup({ ...sourceGroup, fixtureIds: sourceGroup.fixtureIds.filter((id) => id !== sourceId) })
    const newOrder = insertAt(sectionItems.map((item) => item.id), sourceId, dropIndex)
    onSectionReorder(newOrder)
    api.reorderFixtureSection(newOrder)
  }, [sectionItems, insertIndex, containerProps, groups, handleSaveGroup, onSectionReorder, api])

  // ── Removal with undo ──────────────────────────────────────────────────
  // 'hide' takes fixtures off the Custom tab: they keep their name and id
  // and still show on the Full tab, but they go dark and their values are
  // taken out of every scene. 'delete' removes them everywhere. Every removal snapshots
  // fixtures, groups, order and scenes first, and undo restores them.
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null)
  const latest = useRef({ fixtures, groups, sectionOrder, scenes, getChannel })
  latest.current = { fixtures, groups, sectionOrder, scenes, getChannel }

  const removeItems = useCallback(async (
    fixtureIds: string[],
    groupIds: string[],
    message: string,
    mode: 'hide' | 'delete' = 'hide',
  ) => {
    const { fixtures: curFixtures, groups: curGroups, sectionOrder: curOrder, scenes: curScenes, getChannel: readLevel } = latest.current
    const removedGroups = curGroups.filter((g) => groupIds.includes(g.id))
    const removed = new Set(fixtureIds)
    const levels = readFixtureLevels(curFixtures.filter((f) => removed.has(f.id)), readLevel)
    const snapshot: UndoEntry = { message, fixtures: curFixtures, groups: curGroups, order: curOrder, scenes: curScenes, levels }

    // Removed fixtures go dark.
    for (const l of levels) {
      setLocal(l.universe, l.channel, 0)
      api.setChannel({ universe: l.universe, channel: l.channel, value: 0 })
    }

    const hidden = mode === 'hide'
      ? await Promise.all(curFixtures.filter((f) => removed.has(f.id)).map((f) => api.updateFixture({ ...f, hidden: true })))
      : []
    if (mode === 'delete') await Promise.all(fixtureIds.map((id) => api.deleteFixture(id)))
    await Promise.all(groupIds.map((id) => api.deleteGroup(id)))
    let nextGroups = curGroups.filter((g) => !groupIds.includes(g.id))
    // Take removed fixtures out of the groups that remain.
    for (const g of nextGroups) {
      if (g.fixtureIds.some((id) => removed.has(id))) {
        nextGroups = await api.saveGroup({ ...g, fixtureIds: g.fixtureIds.filter((id) => !removed.has(id)) })
      }
    }
    const nextFixtures = mode === 'delete'
      ? curFixtures.filter((f) => !removed.has(f.id))
      : curFixtures.map((f) => hidden.find((h) => h.id === f.id) ?? f)
    const nextOrder = orderAfterUngroup(curOrder, removedGroups).filter((id) => !removed.has(id))

    // Removed fixtures are no longer driven by any scene.
    const stripped = stripFixturesFromScenes(curScenes, curFixtures.filter((f) => removed.has(f.id)))
    const updatedScenes = await Promise.all(stripped.map((sc) =>
      api.updateScene({ id: sc.id, name: sc.name, fadeDuration: sc.fadeDuration, values: sc.values })))
    if (stripped.length > 0) {
      onScenesChange(curScenes.map((sc) => updatedScenes.find((u) => u?.id === sc.id) ?? sc))
    }

    onFixturesChange(nextFixtures)
    onGroupsChange(nextGroups)
    onSectionReorder(nextOrder)
    await api.reorderFixtureSection(nextOrder)
    setGroupStates((prev) => {
      const n = { ...prev }
      for (const id of groupIds) delete n[id]
      return n
    })
    setSelection((prev) => {
      const next = new Set([...prev.selected].filter((id) => !removed.has(id) && !groupIds.includes(id)))
      return next.size === prev.selected.size ? prev : { ...prev, selected: next }
    })
    setUndoEntry(snapshot)
  }, [api, setLocal, onFixturesChange, onGroupsChange, onSectionReorder, onScenesChange])

  const handleUndo = useCallback(async () => {
    const entry = undoEntry
    if (!entry) return
    setUndoEntry(null)
    const { fixtures: curFixtures, groups: curGroups, scenes: curScenes } = latest.current

    // Put the removed fixtures back at the levels they had.
    for (const l of entry.levels ?? []) {
      setLocal(l.universe, l.channel, l.value)
      api.setChannel({ universe: l.universe, channel: l.channel, value: l.value })
    }

    // Put back scene values the removal took out. Name, fade and groups keep
    // any edits made since.
    const sceneFixes = curScenes.flatMap((cur) => {
      const before = entry.scenes.find((sc) => sc.id === cur.id)
      return before && JSON.stringify(before.values) !== JSON.stringify(cur.values) ? [{ cur, values: before.values }] : []
    })
    if (sceneFixes.length > 0) {
      const updatedScenes = await Promise.all(sceneFixes.map(({ cur, values }) =>
        api.updateScene({ id: cur.id, name: cur.name, fadeDuration: cur.fadeDuration, values })))
      onScenesChange(curScenes.map((sc) => updatedScenes.find((u) => u?.id === sc.id) ?? sc))
    }

    // Put back fixtures that are gone or whose Custom visibility changed.
    const changed = entry.fixtures.filter((f) => {
      const cur = curFixtures.find((c) => c.id === f.id)
      return !cur || !!cur.hidden !== !!f.hidden
    })
    const restored = await Promise.all(changed.map((f) => api.updateFixture(f)))
    const nextFixtures = [
      ...curFixtures.map((c) => restored.find((r) => r.id === c.id) ?? c),
      ...restored.filter((r) => !curFixtures.some((c) => c.id === r.id)),
    ]

    let nextGroups = curGroups
    for (const g of entry.groups) {
      const current = nextGroups.find((c) => c.id === g.id)
      if (current && current.fixtureIds.join() === g.fixtureIds.join()) continue
      nextGroups = await api.saveGroup(g)
    }
    const snapshotIds = entry.groups.map((g) => g.id)
    const groupOrder = [
      ...snapshotIds.filter((id) => nextGroups.some((g) => g.id === id)),
      ...nextGroups.map((g) => g.id).filter((id) => !snapshotIds.includes(id)),
    ]
    await api.reorderGroups(groupOrder)
    nextGroups = groupOrder.map((id) => nextGroups.find((g) => g.id === id)!)

    const order = deriveSectionOrder(entry.order, nextFixtures.filter((f) => !f.hidden), nextGroups)
    onFixturesChange(nextFixtures)
    onGroupsChange(nextGroups)
    onSectionReorder(order)
    await api.reorderFixtureSection(order)
  }, [undoEntry, api, setLocal, onFixturesChange, onGroupsChange, onSectionReorder, onScenesChange])

  const dismissUndo = useCallback(() => setUndoEntry(null), [])

  const handleUngroup = useCallback((groupId: string) => {
    const group = groups.find((g) => g.id === groupId)
    if (!group) return
    return removeItems([], [groupId], `Ungrouped "${group.name}"`)
  }, [groups, removeItems])

  const removeGroupWithFixtures = useCallback((groupId: string, mode: 'hide' | 'delete') => {
    const group = groups.find((g) => g.id === groupId)
    if (!group) return
    const n = group.fixtureIds.length
    const verb = mode === 'delete' ? 'Deleted' : 'Removed'
    return removeItems(group.fixtureIds, [groupId], `${verb} "${group.name}" and ${n} fixture${n === 1 ? '' : 's'}`, mode)
  }, [groups, removeItems])

  const handleHideFixture = useCallback((fixture: Fixture) => {
    return removeItems([fixture.id], [], `Removed "${fixture.name}" from Custom`)
  }, [removeItems])

  const handleDeleteFixture = useCallback((fixture: Fixture) => {
    return removeItems([fixture.id], [], `Deleted "${fixture.name}"`, 'delete')
  }, [removeItems])

  const handleDeleteFixtureById = useCallback((id: string) => {
    const fixture = latest.current.fixtures.find((f) => f.id === id)
    return fixture ? handleDeleteFixture(fixture) : undefined
  }, [handleDeleteFixture])

  const handleRestoreFixture = useCallback(async (id: string) => {
    onFixturesChange(await restoreFixtures([id]))
  }, [restoreFixtures, onFixturesChange])

  // Clearing a single-channel name on the Full tab deletes the fixture, with
  // undo, the same as Delete fixture.
  const handleChannelRename = useCallback(async (universe: 0 | 1, channel: number, name: string) => {
    const action = planChannelRename(fixtures, universe, channel, name)
    if (action.kind === 'delete') {
      await handleDeleteFixtureById(action.id)
    } else if (action.kind === 'save') {
      const saved = await api.updateFixture(action.fixture)
      onFixturesChange(fixtures.some((f) => f.id === saved.id)
        ? fixtures.map((f) => f.id === saved.id ? saved : f)
        : [...fixtures, saved])
    }
  }, [fixtures, api, onFixturesChange, handleDeleteFixtureById])

  const handleRemoveSelected = useCallback(() => {
    const plan = computeRemovalPlan(selection.selected, customFixtures, groups)
    return removeItems(plan.fixtureIds, plan.groupIds, describeRemoval(plan.fixtureIds.length, plan.groupIds.length))
  }, [selection, customFixtures, groups, removeItems])

  // Takes a fixture out of its group and puts it on the board right after it.
  const handleRemoveFromGroup = useCallback(async (fixture: Fixture) => {
    const group = groups.find((g) => g.fixtureIds.includes(fixture.id))
    if (!group) return
    const order = latest.current.sectionOrder
    setUndoEntry({ message: `Removed "${fixture.name}" from "${group.name}"`, fixtures, groups, order, scenes })
    await handleSaveGroup({ ...group, fixtureIds: group.fixtureIds.filter((id) => id !== fixture.id) })
    const newOrder = insertAt(order, fixture.id, order.indexOf(group.id) + 1)
    onSectionReorder(newOrder)
    await api.reorderFixtureSection(newOrder)
  }, [groups, fixtures, scenes, handleSaveGroup, onSectionReorder, api])

  const selectionPlan = useMemo(
    () => computeRemovalPlan(selection.selected, customFixtures, groups),
    [selection, customFixtures, groups]
  )

  return (
    <div className={styles.view}>
      <div className={styles.tabBar}>
        <button
          className={`${styles.tab}${tab === 'full' ? ` ${styles.active}` : ''}`}
          onClick={() => setTab('full')}
        >
          Full
        </button>
        <button
          className={`${styles.tab}${tab === 'custom' ? ` ${styles.active}` : ''}`}
          onClick={() => setTab('custom')}
        >
          Custom
        </button>
        <button className={styles.allOffBtn} onClick={handleAllOff} title="Turn all channels off">
          ✕ All Off
        </button>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <button className={styles.sectionLabel} onClick={() => toggleSection('scenes')}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: sectionsCollapsed.scenes ? 'rotate(-90deg)' : 'none', transition: 'transform 0.15s' }}>
              <path d="M6 9l6 6 6-6"/>
            </svg>
            Scenes
          </button>
          {!sectionsCollapsed.scenes && (
            <div className={styles.sectionActions}>
              {activeSceneId && (
                <>
                  <button
                    className={`${styles.sectionActionBtn}${activeSceneModified ? ` ${styles.sectionActionPrimary}` : ''}`}
                    onClick={() => setSceneUpdateTrigger((n) => n + 1)}
                    title={activeSceneModified ? 'Save the current lights into this scene' : 'The lights match this scene'}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/>
                      <path d="M17 21v-8H7v8"/>
                      <path d="M7 3v5h8"/>
                    </svg>
                    Update “{activeSceneName}”
                  </button>
                  <button
                    className={styles.sectionActionBtn}
                    onClick={() => setSceneEditTrigger((n) => n + 1)}
                    title="Rename, change the fade or groups, or delete this scene"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
                      <path d="m15 5 4 4"/>
                    </svg>
                    Scene settings
                  </button>
                </>
              )}
              <button className={styles.sectionActionBtn} onClick={() => setSceneSaveTrigger((n) => n + 1)}>
                {activeSceneId ? 'Save as new scene…' : '+ New scene'}
              </button>
            </div>
          )}
        </div>
        {!sectionsCollapsed.scenes && (
          <ScenesStrip
            scenes={scenes}
            activeSceneId={activeSceneId}
            groups={groups}
            currentGroupStates={groupStates}
            companionPort={companionPort}
            onActivate={handleActivate}
            onSave={handleSave}
            onUpdate={handleSceneUpdate}
            onDelete={handleSceneDelete}
            onReorder={handleSceneReorder}
            saveTrigger={sceneSaveTrigger}
            editTrigger={sceneEditTrigger}
            updateTrigger={sceneUpdateTrigger}
            changes={activeSceneChanges}
            onUpdateValues={handleSaveSceneValues}
          />
        )}
      </div>

      {tab === 'custom' && (
        <>
          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <button className={styles.sectionLabel} onClick={() => toggleSection('groups')}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: sectionsCollapsed.groups ? 'rotate(-90deg)' : 'none', transition: 'transform 0.15s' }}>
                  <path d="M6 9l6 6 6-6"/>
                </svg>
                Groups
              </button>
            </div>
            {!sectionsCollapsed.groups && (
              <GroupStrip
                groups={groups}
                fixtures={fixtures}
                groupStates={groupStates}
                onStateChange={handleStateChange}
                onGroupFull={(groupId) => setGroupChannels(groupId, 255)}
                onGroupMute={(groupId) => setGroupChannels(groupId, 0)}
                onSaveGroup={handleSaveGroup}
                onDeleteGroup={handleUngroup}
                onReorder={handleGroupReorder}
                addTrigger={0}
              />
            )}
          </div>
          <div className={styles.addFixtureRow}>
            <div className={styles.expandCollapseGroup}>
              <button
                className={styles.expandCollapseBtn}
                onClick={handleExpandAll}
                title="Expand all groups and multi-channel fixtures"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
                </svg>
              </button>
              <button
                className={styles.expandCollapseBtn}
                onClick={handleCollapseAll}
                title="Collapse all groups and multi-channel fixtures"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>
                </svg>
              </button>
            </div>
            <div className={styles.addFixtureBtns}>
              <button
                className={styles.addFixtureBtn}
                onClick={() => {
                  setAddMenuOpen(true)
                  setEditMode(false)
                  setSelection({ selected: new Set(), lastClickedId: null })
                }}
              >
                +
              </button>
              <button
                className={`${styles.addFixtureBtn}${editMode ? ` ${styles.addFixtureBtnActive}` : ''}`}
                disabled={sectionItems.length === 0}
                onClick={toggleEditMode}
                aria-pressed={editMode}
              >
                Edit
              </button>
              {editMode && selection.selected.size > 0 && (
                <button
                  className={styles.removeBtn}
                  onClick={handleRemoveSelected}
                  title={describeRemoval(selectionPlan.fixtureIds.length, selectionPlan.groupIds.length, 'todo')
                    + (selectionPlan.groupIds.length > 0 ? ' (their fixtures stay)' : '')}
                >
                  Remove ({selection.selected.size})
                </button>
              )}
            </div>
            <div className={`${styles.layoutToggleGroup} ${styles.layoutToggleRight}`}>
              <button
                className={`${styles.layoutToggleBtn}${!fixturesHorizontal ? ` ${styles.layoutToggleActive}` : ''}`}
                onClick={() => setFixturesHorizontal(false)}
                title="Wrap fixtures onto rows"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" rx="1"/>
                  <rect x="14" y="3" width="7" height="7" rx="1"/>
                  <rect x="3" y="14" width="7" height="7" rx="1"/>
                  <rect x="14" y="14" width="7" height="7" rx="1"/>
                </svg>
              </button>
              <button
                className={`${styles.layoutToggleBtn}${fixturesHorizontal ? ` ${styles.layoutToggleActive}` : ''}`}
                onClick={() => setFixturesHorizontal(true)}
                title="Scroll fixtures horizontally"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12h16M16 8l4 4-4 4"/>
                </svg>
              </button>
            </div>
          </div>
          <div className={`${styles.fixturesSection}${fixturesHorizontal ? ` ${styles.fixturesSectionHorizontal}` : ''}`}>
            {sectionItems.length === 0 && (
              <p className={styles.empty}>No fixtures yet — add some to get started.</p>
            )}
            <div
              className={`${styles.fixtures}${fixturesHorizontal ? ` ${styles.fixturesHorizontal}` : ''}`}
              {...containerProps}
              onDrop={handleContainerDrop}
            >
              {sectionItems.map((item, index) => {
                const { 'data-drag-id': _unused, ...dragHandleProps } = itemProps(item.id)
                return (
                <React.Fragment key={item.id}>
                  {dragId && insertIndex === index && (
                    <div className={styles.insertIndicator} aria-hidden="true" />
                  )}
                  <div
                    className={item.id === dragId ? styles.dragging : undefined}
                    data-drag-id={editMode ? item.id : undefined}
                  >
                    {item.kind === 'group' ? (
                      <GroupCard
                        group={item.group}
                        fader={groupStates[item.group.id]?.fader ?? 100}
                        fixtures={item.group.fixtureIds
                          .map((id) => fixtures.find((f) => f.id === id))
                          .filter((f): f is Fixture => f !== undefined)}
                        getChannel={getChannel}
                        onFaderChange={(fader) => handleStateChange(item.group.id, { fader })}
                        onFull={() => setGroupChannels(item.group.id, 255)}
                        onMute={() => setGroupChannels(item.group.id, 0)}
                        onEdit={() => setEditingGroupId(item.group.id)}
                        onRename={(name) => handleSaveGroup({ ...item.group, name })}
                        onFixtureChange={handleSetChannel}
                        onMultiFixtureChange={handleMultiFixtureChange}
                        onFixtureRename={(fixture, name) => handleFixtureRename(fixture, name)}
                        onFixtureEdit={(fixture) => setEditingFixture(fixture)}
                        onFixtureRemoveFromGroup={handleRemoveFromGroup}
                        onFixtureRemoveFromCustom={handleHideFixture}
                        onFixtureDelete={handleDeleteFixture}
                        onDropFixture={(fixtureId, dropIndex) => handleDropFixtureOnGroup(item.group.id, fixtureId, dropIndex)}
                        onReorderFixtures={(fixtureIds) => handleReorderGroupFixtures(item.group.id, fixtureIds)}
                        horizontal={fixturesHorizontal}
                        isEditing={editMode}
                        selected={selection.selected.has(item.id)}
                        onSelect={(e) => handleItemSelect(item.id, e)}
                        dragHandleProps={editMode ? dragHandleProps : undefined}
                        onUngroup={() => handleUngroup(item.group.id)}
                        onRemoveWithFixtures={() => removeGroupWithFixtures(item.group.id, 'hide')}
                        onDeleteWithFixtures={() => removeGroupWithFixtures(item.group.id, 'delete')}
                        expanded={!collapsedGroups.has(item.group.id)}
                        onExpandChange={(v) => setCollapsedGroups((prev) => {
                          const next = new Set(prev)
                          if (v) next.delete(item.group.id); else next.add(item.group.id)
                          return next
                        })}
                        expandedFixtureIds={new Set(
                          item.group.fixtureIds.filter((id) => !collapsedMultiFixtures.has(id))
                        )}
                        onFixtureExpandChange={toggleMultiFixtureExpand}
                      />
                    ) : item.fixture.channels ? (
                      <MultiFixtureFader
                        fixture={item.fixture}
                        values={Object.fromEntries(
                          item.fixture.channels.map((ch) => [ch.id, getChannel(ch.universe, ch.channel)])
                        )}
                        onChange={(newValues) => handleMultiFixtureChange(item.fixture, newValues)}
                        onRename={(name) => handleFixtureRename(item.fixture, name)}
                        onEdit={() => setEditingFixture(item.fixture)}
                        onRemoveFromCustom={() => handleHideFixture(item.fixture)}
                        onDelete={() => handleDeleteFixture(item.fixture)}
                        groupColor={getFixtureGroupColor(item.fixture.id)}
                        groupMultiplier={getFixtureGroupMultiplier(item.fixture.id)}
                        hasRightNeighbor={index < sectionItems.length - 1}
                        isEditing={editMode}
                        selected={selection.selected.has(item.id)}
                        onSelect={(e) => handleItemSelect(item.id, e)}
                        dragHandleProps={editMode ? dragHandleProps : undefined}
                        expanded={!collapsedMultiFixtures.has(item.fixture.id)}
                        onExpandChange={(v) => toggleMultiFixtureExpand(item.fixture.id, v)}
                      />
                    ) : (
                      <FixtureFader
                        channel={item.fixture.channel}
                        universe={item.fixture.universe}
                        name={item.fixture.name}
                        value={getChannel(item.fixture.universe, item.fixture.channel)}
                        onChange={(v) => handleSetChannel(item.fixture, v)}
                        onRename={(name) => handleFixtureRename(item.fixture, name)}
                        onRemoveFromCustom={() => handleHideFixture(item.fixture)}
                        onDelete={() => handleDeleteFixture(item.fixture)}
                        groupColor={getFixtureGroupColor(item.fixture.id)}
                        groupMultiplier={getFixtureGroupMultiplier(item.fixture.id)}
                        isEditing={editMode}
                        selected={selection.selected.has(item.id)}
                        onSelect={(e) => handleItemSelect(item.id, e)}
                        dragHandleProps={editMode ? dragHandleProps : undefined}
                      />
                    )}
                  </div>
                </React.Fragment>
                )
              })}
              {dragId && insertIndex === sectionItems.length && (
                <div className={styles.insertIndicator} aria-hidden="true" />
              )}
            </div>
          </div>
        </>
      )}

      {addingFixtures && (
        <AddSingleChannelFixturesModal
          existingFixtures={fixtures}
          onApply={handleAddSingleChannelFixtures}
          onClose={() => setAddingFixtures(false)}
        />
      )}

      {addMenuOpen && (
        <AddMenuModal
          onAddChannels={() => { setAddMenuOpen(false); setAddingFixtures(true) }}
          onAddCustomFixture={() => { setAddMenuOpen(false); setAddingMultiChannelFixtures(true) }}
          onAddGroup={() => { setAddMenuOpen(false); setEditingGroupId('new') }}
          onClose={() => setAddMenuOpen(false)}
        />
      )}

      {addingMultiChannelFixtures && (
        <AddMultiChannelFixturesModal
          templates={fixtureTemplates}
          existingFixtures={fixtures}
          onApply={handleCreateFixtures}
          onTemplateSave={handleSaveTemplate}
          onTemplateDelete={handleDeleteTemplate}
          onClose={() => setAddingMultiChannelFixtures(false)}
        />
      )}

      {editingFixture && (
        <CreateFixtureModal
          templates={fixtureTemplates}
          existingFixtures={fixtures}
          initialFixture={editingFixture}
          onApply={handleEditFixture}
          onTemplateSave={handleSaveTemplate}
          onTemplateDelete={handleDeleteTemplate}
          onClose={() => setEditingFixture(null)}
        />
      )}

      {editingGroupId !== null && (
        <Modal
          title={editingGroupId === 'new'
            ? 'New Group'
            : `Edit: ${groups.find((g) => g.id === editingGroupId)?.name ?? ''}`}
          onClose={() => setEditingGroupId(null)}
          centered
        >
          <GroupEditor
            groups={groups}
            fixtures={customFixtures}
            editing={editingGroupId === 'new' ? null : groups.find((g) => g.id === editingGroupId) ?? null}
            onSave={async (group) => { await handleSaveGroup(group); setEditingGroupId(null) }}
            onDelete={async (id) => { setEditingGroupId(null); await handleUngroup(id) }}
            onCancel={() => setEditingGroupId(null)}
          />
        </Modal>
      )}

      <UndoToast message={undoEntry?.message ?? null} onUndo={handleUndo} onDismiss={dismissUndo} />

      {tab === 'full' && (
        <>
          <LiveView
            fixtures={fixtures}
            getChannel={getChannel}
            setChannel={setLocal}
            onRename={handleChannelRename}
            onDeleteFixture={handleDeleteFixtureById}
            onRestoreFixture={handleRestoreFixture}
          />
        </>
      )}
    </div>
  )
}
