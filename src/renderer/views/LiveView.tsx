import { useCallback, useMemo, useState } from 'react'
import { RawFader } from '../components/RawFader'
import { useApi } from '../api/context'
import type { Fixture } from '../../shared/types'
import styles from './LiveView.module.css'

interface Props {
  fixtures: Fixture[]
  getChannel: (universe: 0 | 1, channel: number) => number
  setChannel: (universe: 0 | 1, channel: number, value: number) => void
  onRename: (universe: 0 | 1, channel: number, name: string) => void
}

interface ChannelName {
  label: string
  /** For a multi-channel fixture, the channel's own label to edit. */
  renameValue?: string
}

export function LiveView({ fixtures, getChannel, setChannel, onRename }: Props) {
  const api = useApi()
  const [collapsed, setCollapsed] = useState<Record<0 | 1, boolean>>({ 0: false, 1: false })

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
          }
        }
      } else if (f.universe === 0 || f.universe === 1) {
        map[f.universe][f.channel] = { label: f.name }
      }
    }
    return map
  }, [fixtures])

  const handleChange = useCallback((universe: 0 | 1, channel: number, value: number) => {
    setChannel(universe, channel, value)
    api.setChannel({ universe, channel, value })
  }, [api, setChannel])

  const channels = Array.from({ length: 512 }, (_, i) => i + 1)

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
              {channels.map((ch) => (
                <RawFader
                  key={ch}
                  channel={ch}
                  universe={u}
                  value={getChannel(u, ch)}
                  label={nameByChannel[u][ch]?.label}
                  renameValue={nameByChannel[u][ch]?.renameValue}
                  onChange={(v) => handleChange(u, ch, v)}
                  onRename={(name) => onRename(u, ch, name)}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
