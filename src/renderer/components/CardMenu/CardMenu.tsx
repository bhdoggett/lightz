import { useState, useRef, useLayoutEffect, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import styles from './CardMenu.module.css'

export interface CardMenuItem {
  label: string
  /** Second line saying what the action does, e.g. "Fixtures stay". */
  detail?: string
  danger?: boolean
  onSelect: () => void
}

interface Props {
  items: CardMenuItem[]
  /** Accessible name for the trigger, e.g. "Group actions". */
  label: string
}

const GAP = 4

export function CardMenu({ items, label }: Props) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    setPosition(null)
  }, [])

  // Place the menu below the trigger, or above it when there is no room below,
  // and keep it inside the window horizontally.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return
    const trigger = triggerRef.current.getBoundingClientRect()
    const menu = menuRef.current.getBoundingClientRect()
    const fitsBelow = trigger.bottom + GAP + menu.height <= window.innerHeight
    const top = fitsBelow ? trigger.bottom + GAP : Math.max(GAP, trigger.top - GAP - menu.height)
    const left = Math.min(Math.max(GAP, trigger.left), window.innerWidth - menu.width - GAP)
    setPosition({ top, left })
  }, [open])

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); triggerRef.current?.focus() }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open, close])

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = e.key === 'ArrowDown' ? 1 : -1
    buttons[(index + step + buttons.length) % buttons.length]?.focus()
  }

  if (items.length === 0) return null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger}${open ? ` ${styles.triggerOpen}` : ''}`}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-no-drag
        onClick={(e) => { e.stopPropagation(); if (open) close(); else setOpen(true) }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          className={`${styles.menu}${position ? ` ${styles.placed}` : ''}`}
          style={position ? { '--menu-top': `${position.top}px`, '--menu-left': `${position.left}px` } as React.CSSProperties : undefined}
          onKeyDown={handleMenuKeyDown}
          onClick={(e) => e.stopPropagation()}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`${styles.item}${item.danger ? ` ${styles.danger}` : ''}`}
              onClick={() => { close(); item.onSelect() }}
            >
              <span className={styles.itemLabel}>{item.label}</span>
              {item.detail && <span className={styles.itemDetail}>{item.detail}</span>}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}
