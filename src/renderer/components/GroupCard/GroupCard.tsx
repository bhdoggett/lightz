import React, { useState, useRef, useEffect } from 'react'
import { Slider } from '../Slider'
import { FixtureFader } from '../FixtureFader'
import { MultiFixtureFader } from '../MultiFixtureFader'
import { FaderFooter } from '../FaderFooter'
import { FaderCard } from '../FaderCard'
import { CardMenu, type CardMenuItem } from '../CardMenu'
import type { Group, Fixture } from '../../../shared/types'
import { useDragReorder, type DragHandleProps } from '../../hooks/useDragReorder'
import styles from './GroupCard.module.css'

interface Props {
  group: Group
  fader: number
  fixtures: Fixture[]
  getChannel: (universe: 0 | 1, channel: number) => number
  onFaderChange: (value: number) => void
  onFull: () => void
  onMute: () => void
  onEdit: () => void
  onRename?: (name: string) => void
  onFixtureChange: (fixture: Fixture, value: number) => void
  onMultiFixtureChange: (fixture: Fixture, values: Record<string, number>) => void
  onFixtureRename?: (fixture: Fixture, name: string) => void
  onFixtureEdit?: (fixture: Fixture) => void
  onFixtureRemoveFromGroup?: (fixture: Fixture) => void
  onFixtureRemoveFromCustom?: (fixture: Fixture) => void
  onFixtureDelete?: (fixture: Fixture) => void
  onDropFixture?: (fixtureId: string, index?: number) => void
  onReorderFixtures?: (fixtureIds: string[]) => void
  horizontal?: boolean
  isEditing?: boolean
  selected?: boolean
  onSelect?: (e: React.MouseEvent) => void
  dragHandleProps?: DragHandleProps
  /** Removes the group; its fixtures stay on the board. */
  onUngroup?: () => void
  /** Removes the group and hides its fixtures from the Custom tab. */
  onRemoveWithFixtures?: () => void
  /** Removes the group and deletes every fixture in it. */
  onDeleteWithFixtures?: () => void
  expanded?: boolean
  onExpandChange?: (v: boolean) => void
  expandedFixtureIds?: Set<string>
  onFixtureExpandChange?: (fixtureId: string, expanded: boolean) => void
}

export function GroupCard({
  group, fader, fixtures, getChannel,
  onFaderChange, onFull, onMute, onEdit, onRename,
  onFixtureChange, onMultiFixtureChange,
  onFixtureRename, onFixtureEdit, onFixtureRemoveFromGroup, onFixtureRemoveFromCustom, onFixtureDelete,
  onDropFixture, onReorderFixtures,
  horizontal = false,
  isEditing = false, selected = false, onSelect, dragHandleProps, onUngroup, onRemoveWithFixtures, onDeleteWithFixtures,
  expanded: expandedProp, onExpandChange,
  expandedFixtureIds, onFixtureExpandChange,
}: Props) {
  const [localExpanded, setLocalExpanded] = useState(true)
  const expanded = expandedProp !== undefined ? expandedProp : localExpanded
  const toggleExpanded = () => {
    if (onExpandChange) onExpandChange(!expanded)
    else setLocalExpanded((v) => !v)
  }
  const [fullFlash, setFullFlash] = useState(false)
  const [muteFlash, setMuteFlash] = useState(false)
  const [dropTarget, setDropTarget] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingName) nameInputRef.current?.select()
  }, [editingName])

  const startNameEdit = () => {
    if (!onRename) return
    setNameDraft(group.name)
    setEditingName(true)
  }

  const commitNameEdit = () => {
    setEditingName(false)
    if (onRename && nameDraft.trim()) onRename(nameDraft.trim())
  }

  const handleNameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') commitNameEdit()
    if (e.key === 'Escape') setEditingName(false)
  }

  const handleFull = () => {
    onFull()
    setFullFlash(false)
    requestAnimationFrame(() => setFullFlash(true))
  }

  const handleMute = () => {
    onMute()
    setMuteFlash(false)
    requestAnimationFrame(() => setMuteFlash(true))
  }

  const multiplier = fader / 100

  const fixtureCount = `${fixtures.length} fixture${fixtures.length === 1 ? '' : 's'}`
  const menuItems: CardMenuItem[] = []
  if (onRename) menuItems.push({ label: 'Rename', onSelect: startNameEdit })
  menuItems.push({ label: 'Edit group…', detail: 'Name, color and fixtures', onSelect: onEdit })
  if (onUngroup) menuItems.push({ label: 'Ungroup', detail: 'Removes the group; its fixtures stay', onSelect: onUngroup })
  if (onRemoveWithFixtures && fixtures.length > 0) {
    menuItems.push({ label: 'Remove group and fixtures', detail: `Also removes ${fixtureCount} from Custom`, onSelect: onRemoveWithFixtures })
  }
  if (onDeleteWithFixtures && fixtures.length > 0) {
    menuItems.push({ label: 'Delete group and fixtures', detail: `Also deletes ${fixtureCount} from Full`, danger: true, onSelect: onDeleteWithFixtures })
  }

  const {
    dragId: fixtureDragId,
    insertIndex: fixtureInsertIndex,
    containerProps: fixtureContainerProps,
    itemProps: fixtureItemProps,
  } = useDragReorder(fixtures, (reordered) => onReorderFixtures?.(reordered.map((f) => f.id)))

  const handleFixturePanelDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const sourceId = e.dataTransfer.getData('text/plain')
    const dropIndex = fixtureInsertIndex
    const isMember = fixtures.some((f) => f.id === sourceId)
    fixtureContainerProps.onDrop(e)
    if (sourceId && !isMember && dropIndex !== null) {
      onDropFixture?.(sourceId, dropIndex)
    }
    setDropTarget(false)
  }

  const masterPanel = (
    <div
      className={styles.masterPanel}
      data-testid="group-drop-target"
      onClick={isEditing ? onSelect : undefined}
    >
      <div className={styles.valueRow}>
        {isEditing ? (
          <span
            className={`${styles.faderValue} ${styles.dragHandle}`}
            data-testid="drag-handle"
            onClick={(e) => e.stopPropagation()}
            {...dragHandleProps}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
              <circle cx="2.5" cy="2.5" r="1.2" />
              <circle cx="7.5" cy="2.5" r="1.2" />
              <circle cx="2.5" cy="7.5" r="1.2" />
              <circle cx="7.5" cy="7.5" r="1.2" />
            </svg>
          </span>
        ) : (
          <span className={styles.faderValue}>{fader}%</span>
        )}
      </div>
      <div className={styles.sliderGuard}>
        <Slider
          value={fader}
          min={0}
          max={100}
          height={120}
          fillColor={group.color}
          onChange={onFaderChange}
        />
        {isEditing && <div className={styles.selectOverlay} data-testid="select-overlay" />}
      </div>
      <div className={styles.controls}>
        <button
          className={`${styles.overrideBtn} ${styles.fullBtn}${fullFlash ? ` ${styles.flash}` : ''}`}
          aria-label="full"
          title="Set all to full"
          onClick={isEditing ? undefined : handleFull}
          onAnimationEnd={() => setFullFlash(false)}
        >○</button>
        <button
          className={`${styles.overrideBtn} ${styles.muteBtn}${muteFlash ? ` ${styles.flash}` : ''}`}
          aria-label="mute"
          title="Set all to off"
          onClick={isEditing ? undefined : handleMute}
          onAnimationEnd={() => setMuteFlash(false)}
        >✕</button>
      </div>
      <div
        className={`${styles.nameArea}${onRename ? ` ${styles.renameable}` : ''}`}
        onClick={isEditing ? undefined : startNameEdit}
      >
        {editingName ? (
          <input
            ref={nameInputRef}
            className={styles.renameInput}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitNameEdit}
            onKeyDown={handleNameKeyDown}
            onClick={(e) => e.stopPropagation()}
            placeholder="group name…"
            data-no-drag
          />
        ) : (
          <>
            <span className={styles.groupLabel}>GROUP</span>
            <span className={styles.name}>{group.name}</span>
          </>
        )}
      </div>
      <div className={styles.footerWrap}>
        <FaderFooter variant="controls">
          <div className={styles.footerButtons}>
            <CardMenu label={`${group.name} actions`} items={menuItems} />
            <button
              className={styles.expandBtn}
              aria-label={expanded ? 'Collapse' : 'Expand'}
              title={expanded ? 'Collapse group' : 'Expand group'}
              onClick={(e) => { e.stopPropagation(); toggleExpanded() }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {expanded
                  ? <path d="M15 18l-6-6 6-6"/>
                  : <path d="M9 18l6-6-6-6"/>}
              </svg>
            </button>
          </div>
        </FaderFooter>
      </div>
    </div>
  )

  return (
    <FaderCard
      variant="bordered"
      accentColor={group.color}
      data-testid="group-card"
      className={[
        styles.card,
        expanded ? styles.expanded : '',
        selected ? styles.selected : '',
        dropTarget ? styles.dropTarget : '',
      ].filter(Boolean).join(' ')}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDropTarget(true) }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setDropTarget(false)
        const fixtureId = e.dataTransfer.getData('text/plain')
        if (fixtureId && onDropFixture) onDropFixture(fixtureId)
      }}
    >
      {masterPanel}
      {expanded && (
        <div
          className={`${styles.fixturePanel}${horizontal ? ` ${styles.fixturePanelHorizontal}` : ''}`}
          data-testid="fixture-panel"
          onDragOver={isEditing ? fixtureContainerProps.onDragOver : undefined}
          onDragLeave={isEditing ? fixtureContainerProps.onDragLeave : undefined}
          onDrop={isEditing ? handleFixturePanelDrop : undefined}
        >
          {fixtures.map((fixture, fixtureIndex) => {
            const { 'data-drag-id': _unused, ...handleProps } = fixtureItemProps(fixture.id)
            return (
              <React.Fragment key={fixture.id}>
                {isEditing && fixtureInsertIndex === fixtureIndex && (
                  <div className={styles.insertIndicator} aria-hidden="true" />
                )}
                <FaderCard
                  variant={fixtureIndex > 0 ? 'divider' : 'none'}
                  data-drag-id={isEditing ? fixture.id : undefined}
                  className={fixture.id === fixtureDragId ? styles.dragging : undefined}
                >
                  {fixture.channels ? (
                    <MultiFixtureFader
                      fixture={fixture}
                      values={Object.fromEntries(
                        fixture.channels.map((ch) => [ch.id, getChannel(ch.universe, ch.channel)])
                      )}
                      onChange={(vals) => onMultiFixtureChange(fixture, vals)}
                      onRename={onFixtureRename ? (name) => onFixtureRename(fixture, name) : undefined}
                      onEdit={onFixtureEdit ? () => onFixtureEdit(fixture) : undefined}
                      onRemoveFromGroup={onFixtureRemoveFromGroup ? () => onFixtureRemoveFromGroup(fixture) : undefined}
                      onRemoveFromCustom={onFixtureRemoveFromCustom ? () => onFixtureRemoveFromCustom(fixture) : undefined}
                      onDelete={onFixtureDelete ? () => onFixtureDelete(fixture) : undefined}
                      groupColor={group.color}
                      groupMultiplier={multiplier}
                      hasRightNeighbor={fixtureIndex < fixtures.length - 1}
                      standalone={false}
                      isEditing={isEditing}
                      dragHandleProps={isEditing ? handleProps : undefined}
                      expanded={expandedFixtureIds !== undefined ? expandedFixtureIds.has(fixture.id) : undefined}
                      onExpandChange={onFixtureExpandChange ? (v) => onFixtureExpandChange(fixture.id, v) : undefined}
                    />
                  ) : (
                    <FixtureFader
                      channel={fixture.channel}
                      universe={fixture.universe}
                      name={fixture.name}
                      value={getChannel(fixture.universe, fixture.channel)}
                      onChange={(v) => onFixtureChange(fixture, v)}
                      onRename={onFixtureRename ? (name) => onFixtureRename(fixture, name) : undefined}
                      onRemoveFromGroup={onFixtureRemoveFromGroup ? () => onFixtureRemoveFromGroup(fixture) : undefined}
                      onRemoveFromCustom={onFixtureRemoveFromCustom ? () => onFixtureRemoveFromCustom(fixture) : undefined}
                      onDelete={onFixtureDelete ? () => onFixtureDelete(fixture) : undefined}
                      groupColor={group.color}
                      groupMultiplier={multiplier}
                      standalone={false}
                      isEditing={isEditing}
                      dragHandleProps={isEditing ? handleProps : undefined}
                    />
                  )}
                </FaderCard>
              </React.Fragment>
            )
          })}
          {isEditing && fixtureInsertIndex === fixtures.length && (
            <div className={styles.insertIndicator} aria-hidden="true" />
          )}
          {fixtures.length === 0 && (
            <span className={styles.empty}>No fixtures yet — drag one here, or use ⋯ › Edit group</span>
          )}
        </div>
      )}
    </FaderCard>
  )
}
