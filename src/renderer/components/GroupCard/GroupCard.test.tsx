import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GroupCard } from './GroupCard'
import type { ComponentProps } from 'react'
import type { Group, Fixture } from '../../../shared/types'

const group: Group = { id: 'g1', name: 'Front Wash', color: '#6366f1', fixtureIds: ['f1', 'f2'] }
const fixtures: Fixture[] = [
  { id: 'f1', name: 'Spot L', channel: 1, universe: 0, type: 'dimmer' },
  { id: 'f2', name: 'Spot R', channel: 2, universe: 0, type: 'dimmer' },
]

const defaultProps = {
  group,
  fader: 100,
  fixtures,
  getChannel: (_u: 0 | 1, _ch: number) => 128,
  onFaderChange: vi.fn(),
  onFull: vi.fn(),
  onMute: vi.fn(),
  onEdit: vi.fn(),
  onFixtureChange: vi.fn(),
  onMultiFixtureChange: vi.fn(),
}

describe('GroupCard', () => {
  it('renders group name', () => {
    render(<GroupCard {...defaultProps} />)
    expect(screen.getByText('Front Wash')).toBeInTheDocument()
  })

  it('is expanded by default — fixture faders visible', () => {
    render(<GroupCard {...defaultProps} />)
    expect(screen.getAllByTestId('value-display').length).toBeGreaterThan(1)
    expect(screen.getByTestId('fixture-panel')).toBeInTheDocument()
  })

  it('shows a thin divider between channels when expanded, but not before the first', () => {
    render(<GroupCard {...defaultProps} />)
    const panel = screen.getByTestId('fixture-panel')
    const [first, second] = [...panel.children]
    expect(first.className).not.toMatch(/divider/)
    expect(second.className).toMatch(/divider/)
  })

  it('collapses on click and expands again on second click', async () => {
    render(<GroupCard {...defaultProps} />)
    await userEvent.click(screen.getByRole('button', { name: /collapse/i }))
    expect(screen.queryByTestId('fixture-panel')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /expand/i }))
    expect(screen.getByTestId('fixture-panel')).toBeInTheDocument()
  })

  it('calls onFull when full button clicked', async () => {
    const onFull = vi.fn()
    render(<GroupCard {...defaultProps} onFull={onFull} />)
    await userEvent.click(screen.getByRole('button', { name: /^full$/i }))
    expect(onFull).toHaveBeenCalled()
  })

  it('calls onMute when mute button clicked', async () => {
    const onMute = vi.fn()
    render(<GroupCard {...defaultProps} onMute={onMute} />)
    await userEvent.click(screen.getByRole('button', { name: /^off$/i }))
    expect(onMute).toHaveBeenCalled()
  })

  describe('group menu', () => {
    const openMenu = () => userEvent.click(screen.getByRole('button', { name: 'Front Wash actions' }))

    it('calls onEdit from "Edit group…"', async () => {
      const onEdit = vi.fn()
      render(<GroupCard {...defaultProps} onEdit={onEdit} />)
      await openMenu()
      await userEvent.click(screen.getByRole('menuitem', { name: /edit group/i }))
      expect(onEdit).toHaveBeenCalled()
    })

    it('says Ungroup keeps the fixtures and calls onUngroup', async () => {
      const onUngroup = vi.fn()
      render(<GroupCard {...defaultProps} onUngroup={onUngroup} />)
      await openMenu()
      const item = screen.getByRole('menuitem', { name: /^ungroup/i })
      expect(item).toHaveTextContent('its fixtures stay')
      await userEvent.click(item)
      expect(onUngroup).toHaveBeenCalled()
    })

    it('names how many fixtures "Remove group and fixtures" removes', async () => {
      const onRemoveWithFixtures = vi.fn()
      render(<GroupCard {...defaultProps} onRemoveWithFixtures={onRemoveWithFixtures} />)
      await openMenu()
      const item = screen.getByRole('menuitem', { name: /remove group and fixtures/i })
      expect(item).toHaveTextContent('Also removes 2 fixtures from Custom')
      await userEvent.click(item)
      expect(onRemoveWithFixtures).toHaveBeenCalled()
    })

    it('names how many fixtures "Delete group and fixtures" deletes', async () => {
      const onDeleteWithFixtures = vi.fn()
      render(<GroupCard {...defaultProps} onDeleteWithFixtures={onDeleteWithFixtures} />)
      await openMenu()
      const item = screen.getByRole('menuitem', { name: /delete group and fixtures/i })
      expect(item).toHaveTextContent('Also deletes 2 fixtures from Full')
      await userEvent.click(item)
      expect(onDeleteWithFixtures).toHaveBeenCalled()
    })

    it('opens the name field from "Rename"', async () => {
      render(<GroupCard {...defaultProps} onRename={vi.fn()} />)
      await openMenu()
      await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
      expect(screen.getByPlaceholderText('group name…')).toHaveValue('Front Wash')
    })

    it('offers "Remove from group" on member fixtures', async () => {
      const onFixtureRemoveFromGroup = vi.fn()
      render(<GroupCard {...defaultProps} onFixtureRemoveFromGroup={onFixtureRemoveFromGroup} />)
      await userEvent.click(screen.getByRole('button', { name: 'Spot L actions' }))
      await userEvent.click(screen.getByRole('menuitem', { name: /remove from group/i }))
      expect(onFixtureRemoveFromGroup).toHaveBeenCalledWith(fixtures[0])
    })
  })

  it('calls onFaderChange when slider moved', () => {
    const onFaderChange = vi.fn()
    render(<GroupCard {...defaultProps} onFaderChange={onFaderChange} />)
    // The group master's slider comes first; the member fixtures' sliders follow.
    fireEvent.change(screen.getAllByRole('slider')[0], { target: { value: '60' } })
    expect(onFaderChange).toHaveBeenCalledWith(60)
  })

  it('calls onDropFixture when fixture dragged onto master panel', () => {
    const onDropFixture = vi.fn()
    render(<GroupCard {...defaultProps} onDropFixture={onDropFixture} />)
    const panel = screen.getByTestId('group-drop-target')
    fireEvent.dragOver(panel, { preventDefault: () => {} })
    fireEvent.drop(panel, {
      dataTransfer: { getData: () => 'f99' },
      preventDefault: () => {},
    })
    expect(onDropFixture).toHaveBeenCalledWith('f99')
  })

  describe('edit mode', () => {
    it('renders a drag handle instead of the plain fader value when isEditing', () => {
      render(<GroupCard {...defaultProps} isEditing />)
      expect(screen.getAllByTestId('drag-handle')[0]).toBeInTheDocument()
    })

    it('calls onSelect when the master panel is clicked while editing', async () => {
      const onSelect = vi.fn()
      render(<GroupCard {...defaultProps} isEditing onSelect={onSelect} />)
      await userEvent.click(screen.getAllByTestId('select-overlay')[0])
      expect(onSelect).toHaveBeenCalled()
    })

    it('keeps the full/mute buttons while editing, but they select instead of firing', async () => {
      const onFull = vi.fn()
      const onSelect = vi.fn()
      render(<GroupCard {...defaultProps} isEditing onSelect={onSelect} onFull={onFull} />)
      await userEvent.click(screen.getByRole('button', { name: /^full$/i }))
      expect(onFull).not.toHaveBeenCalled()
      expect(onSelect).toHaveBeenCalled()
    })

    it('collapsing and expanding while editing does not also call onSelect', async () => {
      const onSelect = vi.fn()
      render(<GroupCard {...defaultProps} isEditing onSelect={onSelect} />)
      await userEvent.click(screen.getByRole('button', { name: /collapse/i }))
      await userEvent.click(screen.getByRole('button', { name: /expand/i }))
      expect(onSelect).not.toHaveBeenCalled()
      expect(screen.getAllByTestId('drag-handle').length).toBeGreaterThan(1)
    })

    it('opens the group menu while editing without also calling onSelect', async () => {
      const onUngroup = vi.fn()
      const onSelect = vi.fn()
      render(<GroupCard {...defaultProps} isEditing onSelect={onSelect} onUngroup={onUngroup} />)
      await userEvent.click(screen.getByRole('button', { name: 'Front Wash actions' }))
      await userEvent.click(screen.getByRole('menuitem', { name: /^ungroup/i }))
      expect(onUngroup).toHaveBeenCalled()
      expect(onSelect).not.toHaveBeenCalled()
    })

    it('renders the selected class on the whole card when selected', () => {
      render(<GroupCard {...defaultProps} isEditing selected />)
      expect(screen.getByTestId('group-card').className).toMatch(/selected/)
    })

    it('keeps the selected outline on the whole card, not just the master panel, when the group is expanded', async () => {
      const { rerender } = render(<GroupCard {...defaultProps} />)
      expect(screen.getByTestId('fixture-panel')).toBeInTheDocument()
      rerender(<GroupCard {...defaultProps} isEditing selected />)
      expect(screen.getByTestId('group-card').className).toMatch(/selected/)
      // fixture panel content is still rendered (as drag handles, now that the group is editing)
      expect(screen.getAllByTestId('drag-handle').length).toBeGreaterThan(1)
    })

    it('does not render drag handle or overlay when isEditing is false', () => {
      render(<GroupCard {...defaultProps} />)
      expect(screen.queryByTestId('drag-handle')).not.toBeInTheDocument()
      expect(screen.queryByTestId('select-overlay')).not.toBeInTheDocument()
    })
  })

  describe('within-group drag and drop', () => {
    function stubRect(el: Element, left: number, width: number) {
      (el as HTMLElement).getBoundingClientRect = () => ({
        left, width, right: left + width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => {},
      })
    }

    // RTL's fireEvent.dragOver(el, { clientX }) does not actually apply clientX to
    // the resulting event in this jsdom version — construct a real MouseEvent instead.
    function fireDragOver(el: Element, clientX: number) {
      const event = new MouseEvent('dragover', { clientX, bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: { dropEffect: '' } })
      fireEvent(el, event)
    }

    async function renderExpanded(props: Partial<ComponentProps<typeof GroupCard>> = {}) {
      render(<GroupCard {...defaultProps} isEditing onSelect={vi.fn()} {...props} />)
      const panel = screen.getByTestId('fixture-panel')
      const dragIdEls = Array.from(panel.querySelectorAll('[data-drag-id]')) as HTMLElement[]
      stubRect(dragIdEls[0], 0, 100)
      stubRect(dragIdEls[1], 100, 100)
      return { panel, dragIdEls }
    }

    it('calls onReorderFixtures with the new order when a member fixture is dragged to a new position', async () => {
      const onReorderFixtures = vi.fn()
      const { panel } = await renderExpanded({ onReorderFixtures })

      fireDragOver(panel, 150)
      fireEvent.drop(panel, { preventDefault: () => {}, dataTransfer: { getData: () => 'f1' } })

      expect(onReorderFixtures).toHaveBeenCalledWith(['f2', 'f1'])
    })

    it('calls onDropFixture with a position when a fixture from outside the group is dropped at a specific spot', async () => {
      const onDropFixture = vi.fn()
      const { panel } = await renderExpanded({ onDropFixture })

      fireDragOver(panel, 20)
      fireEvent.drop(panel, { preventDefault: () => {}, dataTransfer: { getData: () => 'external-fixture' } })

      expect(onDropFixture).toHaveBeenCalledWith('external-fixture', 0)
    })

    it('shows an insertion line at the computed position for a fixture dragged in from outside the group', async () => {
      const { panel } = await renderExpanded()

      fireDragOver(panel, 20)

      expect(panel.querySelector('[aria-hidden="true"]')).toBeInTheDocument()
    })

    it('does not reorder or add a fixture when dropped without ever dragging over the panel', async () => {
      const onReorderFixtures = vi.fn()
      const onDropFixture = vi.fn()
      const { panel } = await renderExpanded({ onReorderFixtures, onDropFixture })

      fireEvent.drop(panel, { preventDefault: () => {}, dataTransfer: { getData: () => 'f1' } })

      expect(onReorderFixtures).not.toHaveBeenCalled()
      expect(onDropFixture).not.toHaveBeenCalled()
    })
  })

  it('shows a GROUP label above the group name', () => {
    render(<GroupCard {...defaultProps} />)
    expect(screen.getByText('GROUP')).toBeInTheDocument()
  })

  it('renders its menu/expand controls inside a shared FaderFooter', () => {
    render(<GroupCard {...defaultProps} />)
    // Member fixtures have footers too; find the one holding the group's menu.
    const menu = screen.getByRole('button', { name: 'Front Wash actions' })
    const footer = menu.closest('[data-testid="fader-footer"]')
    expect(footer).not.toBeNull()
    expect(footer).toContainElement(screen.getByRole('button', { name: /collapse/i }))
  })
})
