import type { Fixture } from '../../../shared/types'
import type { ChannelLevel } from '../../utils/sceneValues'
import { brightnessRatios, fixtureBrightness, setFixtureBrightness, hasColor, fixtureColor, setFixtureColor } from '../../utils/fixtureLevels'
import { roleToFillColor } from '../../utils/colorSync'
import { Slider } from '../Slider'
import styles from './LightInspector.module.css'

interface Props {
  fixtures: Fixture[]
  getChannel: (universe: 0 | 1, channel: number) => number
  onSetChannels: (levels: ChannelLevel[]) => void
  onClose: () => void
  // Each fixture's colour balance from before it was turned off, kept by the
  // caller so that it outlives this panel. Off then back up keeps the colour.
  balances?: Record<string, Record<string, number>>
}

const percent = (v: number) => `${Math.round((v / 255) * 100)}%`

// Edits the lights selected in the visualizer: brightness for all of them,
// colour when they all have colour channels, and each channel when only one
// multi-channel light is selected.
export function LightInspector({ fixtures, getChannel, onSetChannels, onClose, balances = {} }: Props) {
  if (fixtures.length === 0) return null
  const single = fixtures.length === 1 ? fixtures[0] : null
  const brightness = Math.round(
    fixtures.reduce((sum, f) => sum + fixtureBrightness(f, getChannel), 0) / fixtures.length
  )
  const allColor = fixtures.every(hasColor)
  const color = allColor ? fixtureColor(fixtures[0], getChannel) : null
  for (const f of fixtures) {
    const ratios = brightnessRatios(f, getChannel)
    if (ratios) balances[f.id] = ratios
  }

  const setBrightness = (level: number) =>
    onSetChannels(fixtures.flatMap((f) => setFixtureBrightness(f, getChannel, level, balances[f.id])))
  const setColor = (hex: string) => onSetChannels(fixtures.flatMap((f) => setFixtureColor(f, hex)))

  return (
    <div className={styles.inspector} role="dialog" aria-label="Light settings" onMouseDown={(e) => e.stopPropagation()}>
      <div className={styles.header}>
        <span className={styles.title}>{single ? single.name : `${fixtures.length} lights`}</span>
        <button className={styles.closeBtn} onClick={onClose} aria-label="Close light settings" title="Close (Esc)">×</button>
      </div>

      <label className={styles.row}>
        <span className={styles.rowLabel}>Brightness</span>
        <Slider
          orientation="horizontal"
          ariaLabel="Brightness"
          value={brightness}
          fillColor={color && color !== '#000000' ? color : undefined}
          onChange={setBrightness}
        />
        <span className={styles.value}>{percent(brightness)}</span>
      </label>

      <div className={styles.quickRow}>
        <button className={styles.quickBtn} onClick={() => setBrightness(0)}>Off</button>
        <button className={styles.quickBtn} onClick={() => setBrightness(128)}>50%</button>
        <button className={styles.quickBtn} onClick={() => setBrightness(255)}>Full</button>
      </div>

      {color && (
        <label className={styles.row}>
          <span className={styles.rowLabel}>Colour</span>
          <input
            type="color"
            className={styles.colorInput}
            value={color}
            aria-label="Colour"
            onChange={(e) => setColor(e.target.value)}
          />
          <span className={styles.value}>{color}</span>
        </label>
      )}

      {single?.channels && (
        <div className={styles.channels}>
          <span className={styles.sectionLabel}>Channels</span>
          {single.channels.map((ch) => {
            const v = getChannel(ch.universe, ch.channel)
            return (
              <label key={ch.id} className={styles.row}>
                <span className={styles.rowLabel}>{ch.label}</span>
                <Slider
                  orientation="horizontal"
                  ariaLabel={ch.label}
                  value={v}
                  fillColor={roleToFillColor(ch.role)}
                  onChange={(value) => onSetChannels([{ universe: ch.universe, channel: ch.channel, value }])}
                />
                <span className={styles.value}>{v}</span>
              </label>
            )
          })}
        </div>
      )}

      <span className={styles.hint}>Shift-click lights to edit several at once.</span>
    </div>
  )
}
