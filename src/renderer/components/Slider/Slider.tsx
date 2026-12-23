import type React from 'react'
import styles from './Slider.module.css'

interface Props {
  value: number
  min?: number
  max?: number
  height?: number
  stretch?: boolean
  fillColor?: string
  disabled?: boolean
  groupMultiplier?: number
  // Horizontal sliders fill the width of their container; `height` and
  // `stretch` apply only to vertical ones.
  orientation?: 'vertical' | 'horizontal'
  ariaLabel?: string
  onChange: (value: number) => void
}

export function Slider({ value, min = 0, max = 255, height = 120, stretch = false, fillColor, disabled = false, groupMultiplier, orientation = 'vertical', ariaLabel, onChange }: Props) {
  const fillPct = `${((value - min) / (max - min)) * 100}%`
  const effectivePct = groupMultiplier !== undefined
    ? `${((value - min) / (max - min)) * groupMultiplier * 100}%`
    : undefined
  const horizontal = orientation === 'horizontal'
  return (
    <input
      type="range"
      role="slider"
      aria-label={ariaLabel}
      className={horizontal ? styles.horizontal : styles.slider}
      style={{
        ...(horizontal ? {} : { height: stretch ? '100%' : `${height}px` }),
        ['--fill-pct']: fillPct,
        ...(effectivePct ? { ['--effective-pct']: effectivePct } : {}),
        ...(fillColor ? { ['--fill-color']: fillColor } : {}),
      } as React.CSSProperties}
      min={min}
      max={max}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}
