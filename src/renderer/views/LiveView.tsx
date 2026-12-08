import { useCallback, useMemo, useState } from 'react'
import { RawFader } from '../components/RawFader'
import { CardMenu, type CardMenuItem } from '../components/CardMenu'
import { useApi } from '../api/context'
import type { Fixture } from '../../shared/types'
import styles from './LiveView.module.css'

interface Props {
  fixtures: Fixture[]
  getChannel: (universe: 0 | 1, channel: number) => number
  setChannel: (universe: 0 | 1, channel: number, value: number) => void
  onRename: (universe: 0 | 1, channel: number, name: string) => void
  /** Deletes the fixture everywhere. */
  onDeleteFixture?: (fixtureId: string) => void
  /** Puts a fixture removed from the Custom tab back on it. */
  onRestoreFixture?: (fixtureId: string) => void
}

interface ChannelName {
  label: string
  /** For a multi-channel fixture, the channel's own label to edit. */
  renameValue?: string
  fixture: Fixture
}

export function LiveView({ fixtures, getChannel, setChannel, onRename, onDeleteFixture, onRestoreFixture }: Props) {
  const api = useApi()
  const [collapsed, setCollapsed] = useState<Record<0 | 1, boolean>>({ 0: false, 1: false })
  // Which channel's name field a menu Rename opened, and a counter to open it.
  const [rename, setRename] = useState({ key: '', n: 0 })

  // What each channel is called. A single-channel fixture's name is its
  // channel's name. Each channel of a multi-channel fixture shows
  // "Label · Fixture" (label first, as the column is narrow), and renaming
  // it edits only that channel's label.
  const nameByChannel = useMemo(() => {
    const map: Record<0 | 1, Record<number, ChannelName>> = { 0: {}, 1: {} }
    for (const f of fixtures) {
      if (f.channels) {
        for (const c of f.channels) {
          if (c.universe !== 0 && c.universe !== 1) continue
          map[c.universe][c.channel] = {
            label: c.label ? `${c.label} · ${f.name}` : f.name,
            renameValue: c.label,
            fixture: f,
          }
        }
      } else if (f.universe === 0 || f.universe === 1) {
        map[f.universe][f.channel] = { label: f.name, fixture: f }
      }
    }
    return map
  }, [fixtures])

  const handleChange = useCallback((universe: 0 | 1, channel: number, value: number) => {
    setChannel(universe, channel, value)
    api.setChannel({ universe, channel, value })
  }, [api, setChannel])

  const channels = Array.from({ length: 512 }, (_, i) => i + 1)

  const menuFor = (key: string, owner: ChannelName): CardMenuItem[] => {
    const f = owner.fixture
    const items: CardMenuItem[] = [
      { label: 'Rename', onSelect: () => setRename((prev) => ({ key, n: prev.n + 1 })) },
    ]
    if (f.hidden && onRestoreFixture) {
      items.push({ label: 'Add back to Custom', detail: 'It was removed from the Custom tab', onSelect: () => onRestoreFixture(f.id) })
    }
    if (onDeleteFixture) {
      const detail = f.channels
        ? `Deletes "${f.name}" and all ${f.channels.length} of its channels`
        : 'Removes it from Custom and Full'
      items.push({ label: 'Delete fixture', detail, danger: true, onSelect: () => onDeleteFixture(f.id) })
    }
    return items
  }

  return (
    <div className={styles.view}>
      {([0, 1] as const).map((u) => (
        <div key={u} className={styles.universeSection}>
          <button
            className={styles.universeLabel}
            onClick={() => setCollapsed((prev) => ({ ...prev, [u]: !prev[u] }))}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: collapsed[u] ? 'rotate(-90deg)' : 'none', transition: 'transform 0.15s' }}>
              <path d="M6 9l6 6 6-6"/>
            </svg>
            Universe {u + 1}
          </button>
          {!collapsed[u] && (
            <div className={styles.strip}>
              {channels.map((ch) => {
                const owner = nameByChannel[u][ch]
                const key = `${u}-${ch}`
                return (
                  <div key={ch} className={styles.channel}>
                    <RawFader
                      channel={ch}
                      universe={u}
                      value={getChannel(u, ch)}
                      label={owner?.label}
                      renameValue={owner?.renameValue}
                      onChange={(v) => handleChange(u, ch, v)}
                      onRename={(name) => onRename(u, ch, name)}
                      renameTrigger={rename.key === key ? rename.n : 0}
                    />
                    <div className={styles.menuSlot}>
                      {owner && (
                        <CardMenu label={`Channel ${u + 1}-${ch} actions`} items={menuFor(key, owner)} />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
