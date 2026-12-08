// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { CardMenu } from './CardMenu'

const items = () => [
  { label: 'Rename', onSelect: vi.fn() },
  { label: 'Ungroup', detail: 'Its fixtures stay', onSelect: vi.fn() },
  { label: 'Delete', danger: true, onSelect: vi.fn() },
]

describe('CardMenu', () => {
  it('is closed until the trigger is clicked', () => {
    render(<CardMenu label="Group actions" items={items()} />)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Group actions' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByText('Its fixtures stay')).toBeInTheDocument()
  })

  it('runs the chosen item and closes', () => {
    const list = items()
    render(<CardMenu label="Group actions" items={list} />)
    fireEvent.click(screen.getByRole('button', { name: 'Group actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /ungroup/i }))
    expect(list[1].onSelect).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes on Escape and on a click outside', () => {
    render(<CardMenu label="Group actions" items={items()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Group actions' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Group actions' }))
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('does not let the trigger click reach the card underneath', () => {
    const onCardClick = vi.fn()
    render(<div onClick={onCardClick}><CardMenu label="Group actions" items={items()} /></div>)
    fireEvent.click(screen.getByRole('button', { name: 'Group actions' }))
    expect(onCardClick).not.toHaveBeenCalled()
  })

  it('renders nothing without items', () => {
    const { container } = render(<CardMenu label="Group actions" items={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
