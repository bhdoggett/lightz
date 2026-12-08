// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { UndoToast } from './UndoToast'

describe('UndoToast', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('renders nothing without a message', () => {
    const { container } = render(<UndoToast message={null} onUndo={vi.fn()} onDismiss={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('calls onUndo from the Undo button', () => {
    const onUndo = vi.fn()
    render(<UndoToast message='Ungrouped "Front"' onUndo={onUndo} onDismiss={vi.fn()} />)
    expect(screen.getByText('Ungrouped "Front"')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalled()
  })

  it('dismisses itself after the duration', () => {
    const onDismiss = vi.fn()
    render(<UndoToast message="Deleted 1 fixture" onUndo={vi.fn()} onDismiss={onDismiss} duration={1000} />)
    act(() => { vi.advanceTimersByTime(1000) })
    expect(onDismiss).toHaveBeenCalled()
  })
})
