import { useState, useRef } from 'react'
import type { Fixture, FixtureChannel } from '../../../shared/types'
import { channelValuesToDisplayHex, pickerHexToChannelValues, isColorRole, roleToFillColor } from '../../utils/colorSync'
import { computeRatios, applyRatios } from '../../utils/gangFader'
import { RawFader } from '../RawFader'
import { ColorPickerPopover } from '../ColorPickerPopover'
import { FaderFooter } from '../FaderFooter'
import { FaderCard } from '../FaderCard'
import { CardMenu, type CardMenuItem } from '../CardMenu'
import { useApi } from '../../api/context'
import type { DragHandleProps } from '../../hooks/useDragReorder'
import styles from './MultiFixtureFader.module.css'

interface Props {
  fixture: Fixture
  values: Record<string, number>
  onChange: (values: Record<string, number>) => void
  onRename?: (name: string) => void
  onEdit?: () => void
  /** Shown as "Remove from group" in the card menu; the fixture stays. */
  onRemoveFromGroup?: () => void
  /** Hides the fixture from the Custom tab; it keeps its name. */
  onRemoveFromCustom?: () => void
  /** Deletes the fixture everywhere. */
  onDelete?: () => void
  groupColor?: string
  groupMultiplier?: number
  hasRightNeighbor?: boolean
  standalone?: boolean
  isEditing?: boolean
  selected?: boolean
  onSelect?: (e: React.MouseEvent) => void
  dragHandleProps?: DragHandleProps
  expanded?: boolean
  onExpandChange?: (v: boolean) => void
}

export function MultiFixtureFader({
  fixture, values, onChange, onRename, onEdit, onRemoveFromGroup, onRemoveFromCustom, onDelete, groupColor, groupMultiplier, hasRightNeighbor = true,
  standalone = true, isEditing, selected, onSelect, dragHandleProps,
  expanded: expandedProp, onExpandChange,
}: Props) {
  const api = useApi()
  const channels = fixture.channels!
  const [localExpanded, setLocalExpanded] = useState(true)
  const expanded = expandedProp !== undefined ? expandedProp : localExpanded
  const toggleExpanded = () => {
    if (onExpandChange) onExpandChange(!expanded)
    else setLocalExpanded((v) => !v)
  }
  const ratiosRef = useRef<Record<string, number>>({})
  const cardRef = useRef<HTMLDivElement>(null)
  const [channelLinks, setChannelLinks] = useState<Record<string, boolean>>(
    () => Object.fromEntries(channels.map((ch) => [ch.id, ch.linked]))
  )

  const effectiveChannels = channels.map((ch) => ({ ...ch, linked: channelLinks[ch.id] ?? ch.linked }))

  const colorChannels = channels.filter((ch) => isColorRole(ch.role))
  const linkedChannels = effectiveChannels.filter((ch) => ch.linked)
  const displayHex = channelValuesToDisplayHex(colorChannels, values)
  // Chroma hex excludes white so the picker cursor tracks only what the picker controls
  const chromaHex = channelValuesToDisplayHex(colorChannels.filter((ch) => ch.role !== 'white'), values)

  const masterDisplay = Math.max(...linkedChannels.map((ch) => values[ch.id] ?? 0), 0)

  if (masterDisplay > 0) {
    ratiosRef.current = computeRatios(effectiveChannels, values)
  }

  const handleMasterChange = (newVal: number) => {
    const applied = applyRatios(effectiveChannels, ratiosRef.current, newVal)
    onChange({ ...values, ...applied })
  }

  const handleLinkToggle = async (channelId: string) => {
    const newLinked = !(channelLinks[channelId] ?? true)
    setChannelLinks((prev) => ({ ...prev, [channelId]: newLinked }))
    const updatedChannels = channels.map((ch) =>
      ch.id === channelId ? { ...ch, linked: newLinked } : ch
    )
    await api.updateFixture({ ...fixture, channels: updatedChannels })
  }

  const handleChannelChange = (ch: FixtureChannel, newVal: number) => {
    onChange({ ...values, [ch.id]: newVal })
  }

  const handleColorPick = (hex: string) => {
    const derived = pickerHexToChannelValues(hex, colorChannels)
    const next = { ...values }
    for (const [id, val] of Object.entries(derived)) next[id] = val
    onChange(next)
  }

  const [renameTrigger, setRenameTrigger] = useState(0)

  const menuItems: CardMenuItem[] = []
  if (onRename) menuItems.push({ label: 'Rename', onSelect: () => setRenameTrigger((n) => n + 1) })
  if (onEdit) menuItems.push({ label: 'Edit fixture…', detail: 'Channels, roles and labels', onSelect: onEdit })
  if (onRemoveFromGroup) menuItems.push({ label: 'Remove from group', detail: 'The fixture stays on the board', onSelect: onRemoveFromGroup })
  if (onRemoveFromCustom) menuItems.push({ label: 'Remove from Custom', detail: 'Keeps its name; add it back from +', onSelect: onRemoveFromCustom })
  if (onDelete) menuItems.push({ label: 'Delete fixture', detail: 'Also removes its name from Full', danger: true, onSelect: onDelete })

  const fixtureMenu = <CardMenu label={`${fixture.name || 'Fixture'} actions`} items={menuItems} />

  const colorPicker = colorChannels.length > 0 ? (
    <ColorPickerPopover
      color={chromaHex}
      swatchColor={displayHex}
      anchorRef={cardRef}
      onChange={handleColorPick}
      onClick={(e) => e.stopPropagation()}
      disabled={isEditing}
    />
  ) : null

  const expandBtn = (
    <button
      className={styles.expandBtn}
      onClick={(e) => { e.stopPropagation(); toggleExpanded() }}
      title={expanded ? 'Collapse channels' : 'Expand channels'}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {expanded
          ? <path d="M15 18l-6-6 6-6"/>
          : <path d="M9 18l6-6-6-6"/>}
      </svg>
    </button>
  )

  const masterPanel = (
    <>
      <div>
        <RawFader
          value={masterDisplay}
          label={fixture.name}
          channelLabel="MULTI"
          onChange={handleMasterChange}
          onRename={onRename}
          fillColor={groupColor}
          groupMultiplier={groupMultiplier}
          isEditing={isEditing}
          onSelect={onSelect}
          dragHandleProps={dragHandleProps}
          renameTrigger={renameTrigger}
        />
      </div>
      <FaderFooter variant="controls">
        <div
          className={styles.controlRow}
          onClick={isEditing ? onSelect : undefined}
        >
          {fixtureMenu}
          {colorPicker}
          {expandBtn}
        </div>
      </FaderFooter>
    </>
  )

  return (
    <FaderCard
      ref={cardRef}
      variant={standalone ? 'bordered' : 'none'}
      data-testid="multi-fixture-card"
      className={[styles.card, selected ? styles.selected : ''].filter(Boolean).join(' ')}
    >
      {expanded ? (
        <div className={[
          styles.expandedPanel,
          hasRightNeighbor && !standalone ? styles.borderRight : '',
        ].filter(Boolean).join(' ')}>
          <div className={styles.masterPanel}>
            {masterPanel}
          </div>
          <div className={styles.rightPanel}>
            <div className={styles.subFaders}>
              {channels.map((ch, chIndex) => {
                const isLinked = channelLinks[ch.id] ?? ch.linked
                return (
                  <FaderCard
                    key={ch.id}
                    variant={chIndex > 0 ? 'divider' : 'none'}
                    className={styles.subFaderWrap}
                  >
                    <RawFader
                      channel={ch.channel}
                      universe={ch.universe}
                      value={values[ch.id] ?? 0}
                      label={ch.label}
                      onChange={(v) => handleChannelChange(ch, v)}
                      fillColor={roleToFillColor(ch.role)}
                      groupMultiplier={isLinked ? groupMultiplier : undefined}
                      isEditing={isEditing}
                    />
                    <div className={styles.subFaderFooter}>
                      <div className={styles.subFaderDivider} />
                      <div className={styles.subFaderLinkRow}>
                        <button
                          className={`${styles.linkBtn}${isLinked ? ` ${styles.linked}` : ''}`}
                          title={isLinked ? 'Unlink from master' : 'Link to master'}
                          onClick={(e) => { e.stopPropagation(); handleLinkToggle(ch.id) }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                          </svg>
                        </button>
                      </div>
                    </div>
                  </FaderCard>
                )
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.collapsed}>
          {masterPanel}
        </div>
      )}
    </FaderCard>
  )
}
