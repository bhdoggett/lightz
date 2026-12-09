import { useState } from 'react'
import { RawFader } from '../RawFader'
import { FaderFooter } from '../FaderFooter'
import { FaderCard } from '../FaderCard'
import { CardMenu, type CardMenuItem } from '../CardMenu'
import type { DragHandleProps } from '../../hooks/useDragReorder'
import styles from './FixtureFader.module.css'

interface Props {
  channel: number
  universe?: 0 | 1
  name: string
  value: number
  onChange: (value: number) => void
  onRename?: (name: string) => void
  /** Shown as "Remove from group" in the card menu; the fixture stays. */
  onRemoveFromGroup?: () => void
  /** Hides the fixture from the Custom tab; it keeps its name. */
  onRemoveFromCustom?: () => void
  /** Deletes the fixture everywhere. */
  onDelete?: () => void
  groupColor?: string
  groupMultiplier?: number
  standalone?: boolean
  isEditing?: boolean
  selected?: boolean
  onSelect?: (e: React.MouseEvent) => void
  dragHandleProps?: DragHandleProps
}

export function FixtureFader({
  channel, universe, name, value, onChange, onRename, onRemoveFromGroup, onRemoveFromCustom, onDelete,
  groupColor, groupMultiplier,
  standalone = true, isEditing, selected, onSelect, dragHandleProps,
}: Props) {
  const [renameTrigger, setRenameTrigger] = useState(0)

  const menuItems: CardMenuItem[] = []
  if (onRename) menuItems.push({ label: 'Rename', onSelect: () => setRenameTrigger((n) => n + 1) })
  if (onRemoveFromGroup) menuItems.push({ label: 'Remove from group', detail: 'The fixture stays on the board', onSelect: onRemoveFromGroup })
  if (onRemoveFromCustom) menuItems.push({ label: 'Remove from Custom', detail: 'Keeps its name; add it back from +', onSelect: onRemoveFromCustom })
  if (onDelete) menuItems.push({ label: 'Delete fixture', detail: 'Also removes its name from Full', danger: true, onSelect: onDelete })

  return (
    <FaderCard variant={standalone ? 'bordered' : 'none'} className={styles.wrapper}>
      <RawFader
        channel={channel}
        universe={universe}
        value={value}
        label={name}
        onChange={onChange}
        onRename={onRename}
        fillColor={groupColor}
        groupMultiplier={groupMultiplier}
        isEditing={isEditing}
        selected={selected}
        onSelect={onSelect}
        dragHandleProps={dragHandleProps}
        renameTrigger={renameTrigger}
      />
      {onRemoveFromGroup || onRemoveFromCustom || onDelete ? (
        <FaderFooter variant="controls">
          <div className={styles.controls}>
            <CardMenu label={`${name || 'Fixture'} actions`} items={menuItems} />
          </div>
        </FaderFooter>
      ) : (
        <FaderFooter variant="filler" />
      )}
    </FaderCard>
  )
}
