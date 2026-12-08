import { useState, useCallback } from 'react'
import { Modal } from '../Modal'
import { ChannelGrid, type ChannelCell } from '../ChannelGrid'
import type { Fixture } from '../../../shared/types'
import { getUsedChannels, getChannelOwners, describeOwner } from '../../utils/fixtureChannelAvailability'
import styles from './AddSingleChannelFixturesModal.module.css'
import gridStyles from '../ChannelGrid/ChannelGrid.module.css'

interface Props {
  existingFixtures: Fixture[]
  /** New fixtures, and ids of fixtures removed from Custom to add back. */
  onApply: (toAdd: Fixture[], restoreIds: string[]) => void
  onClose: () => void
}

function parseRange(input: string): number[] {
  const result: number[] = []
  for (const part of input.split(',')) {
    const t = part.trim()
    const range = t.match(/^(\d+)-(\d+)$/)
    if (range) {
      const a = Math.min(parseInt(range[1]), 512)
      const b = Math.min(parseInt(range[2]), 512)
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) result.push(i)
    } else {
      const n = parseInt(t)
      if (!isNaN(n) && n >= 1 && n <= 512) result.push(n)
    }
  }
  return [...new Set(result)].sort((a, b) => a - b)
}

export function AddSingleChannelFixturesModal({ existingFixtures, onApply, onClose }: Props) {
  const [universe, setUniverse] = useState<0 | 1>(0)
  const [rangeInput, setRangeInput] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [names, setNames] = useState<Record<number, string>>({})
  const [restoring, setRestoring] = useState<Set<string>>(new Set())

  const usedChannels = getUsedChannels(existingFixtures, universe)
  const owners = getChannelOwners(existingFixtures, universe)

  const switchUniverse = (u: 0 | 1) => {
    setUniverse(u)
    setSelected(new Set())
    setNames({})
    setRestoring(new Set())
    setRangeInput('')
  }

  const toggleChannel = useCallback((ch: number) => {
    const owner = owners.get(ch)
    if (owner?.hidden) {
      setRestoring((prev) => {
        const next = new Set(prev)
        if (next.has(owner.fixtureId)) next.delete(owner.fixtureId)
        else next.add(owner.fixtureId)
        return next
      })
      return
    }
    if (usedChannels.has(ch)) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(ch)) { next.delete(ch) } else { next.add(ch) }
      return next
    })
  }, [usedChannels, owners])

  const applyRange = () => {
    const picked = parseRange(rangeInput)
    setSelected(new Set(picked.filter((ch) => !usedChannels.has(ch))))
    const hiddenIds = picked.map((ch) => owners.get(ch)).filter((o) => o?.hidden).map((o) => o!.fixtureId)
    setRestoring(new Set(hiddenIds))
  }

  const getCell = (ch: number): ChannelCell => {
    const owner = owners.get(ch)
    if (owner?.hidden) {
      return {
        className: restoring.has(owner.fixtureId) ? gridStyles.selected : gridStyles.restorable,
        title: describeOwner(ch, owner),
        name: owner.fixtureName,
      }
    }
    if (owner) return { className: gridStyles.unavailable, title: describeOwner(ch, owner), name: owner.fixtureName }
    const isSelected = selected.has(ch)
    return {
      className: isSelected ? gridStyles.selected : '',
      title: `Channel ${ch}`,
      name: isSelected ? names[ch]?.trim() || undefined : undefined,
    }
  }

  const sortedSelected = [...selected].sort((a, b) => a - b)

  const handleApply = () => {
    const toAdd: Fixture[] = sortedSelected.map((ch) => ({
      id: crypto.randomUUID(),
      name: names[ch]?.trim() || `Ch ${String(ch).padStart(3, '0')}`,
      channel: ch,
      universe,
      type: 'dimmer',
    }))
    onApply(toAdd, [...restoring])
  }

  const total = sortedSelected.length + restoring.size

  return (
    <Modal
      title="Add Single-Channel Fixtures"
      onClose={onClose}
      minWidth="520px"
      maxWidth="620px"
      footer={
        <div className={styles.footer}>
          <button className={styles.cancelBtn} onClick={onClose}>Cancel</button>
          <button className={styles.addBtn} disabled={total === 0} onClick={handleApply}>
            {total > 1 ? `Add ${total} Fixtures` : 'Add Fixture'}
          </button>
        </div>
      }
    >
      <div className={styles.body}>

        <div className={styles.universeRow}>
          <span className={styles.universeLabel}>Universe</span>
          <button className={`${styles.uBtn}${universe === 0 ? ` ${styles.active}` : ''}`} onClick={() => switchUniverse(0)}>U1</button>
          <button className={`${styles.uBtn}${universe === 1 ? ` ${styles.active}` : ''}`} onClick={() => switchUniverse(1)}>U2</button>
        </div>

        <div className={styles.rangeRow}>
          <input
            className={styles.rangeInput}
            placeholder="e.g. 1-8 or 1,3,5 or 1-4,7,9-12"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyRange()}
          />
          <button className={styles.uBtn} onClick={applyRange}>Select</button>
          <span className={styles.rangeHint}>or click below</span>
        </div>

        <ChannelGrid
          label="Click a free channel to add a fixture, or a dashed one to add it back"
          onCellClick={toggleChannel}
          getCell={getCell}
        />

        {sortedSelected.length > 0 && (
          <div>
            <div className={styles.gridLabel}>
              Name {sortedSelected.length} fixture{sortedSelected.length !== 1 ? 's' : ''}
            </div>
            <div className={styles.nameList}>
              {sortedSelected.map((ch) => (
                <div key={ch} className={styles.nameRow}>
                  <span className={styles.channelBadge}>{String(ch).padStart(3, '0')}</span>
                  <input
                    className={styles.nameInput}
                    placeholder={`Ch ${String(ch).padStart(3, '0')}`}
                    value={names[ch] ?? ''}
                    onChange={(e) => setNames((prev) => ({ ...prev, [ch]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </Modal>
  )
}
