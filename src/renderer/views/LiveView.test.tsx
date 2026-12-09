import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LiveView } from './LiveView'

const mockSetChannel = vi.fn()
const mockGetChannel = vi.fn().mockReturnValue(0)

vi.mock('../api/context', () => ({
  useApi: () => ({
    setChannel: mockSetChannel,
  }),
}))

const defaultProps = {
  fixtures: [],
  getChannel: mockGetChannel,
  setChannel: vi.fn(),
  onRename: vi.fn(),
}

describe('LiveView', () => {
  beforeEach(() => {
    mockSetChannel.mockClear()
    mockGetChannel.mockClear()
    mockGetChannel.mockReturnValue(0)
  })

  it('renders 512 channel faders for each of the two universes', () => {
    render(<LiveView {...defaultProps} />)
    expect(screen.getByText('1-001')).toBeInTheDocument()
    expect(screen.getByText('1-512')).toBeInTheDocument()
    expect(screen.getByText('2-001')).toBeInTheDocument()
    expect(screen.getByText('2-512')).toBeInTheDocument()
  })

  it('renders 1024 sliders across both universes', () => {
    render(<LiveView {...defaultProps} />)
    expect(screen.getAllByRole('slider')).toHaveLength(1024)
  })

  it('calls setChannel IPC when a slider changes', () => {
    render(<LiveView {...defaultProps} />)
    fireEvent.change(screen.getAllByRole('slider')[0], { target: { value: '100' } })
    expect(mockSetChannel).toHaveBeenCalledWith({ universe: 0, channel: 1, value: 100 })
  })

  it('sends a universe 2 slider change with universe 1', () => {
    const setChannelProp = vi.fn()
    render(<LiveView {...defaultProps} setChannel={setChannelProp} />)
    fireEvent.change(screen.getAllByRole('slider')[512], { target: { value: '42' } })
    expect(setChannelProp).toHaveBeenCalledWith(1, 1, 42)
    expect(mockSetChannel).toHaveBeenCalledWith({ universe: 1, channel: 1, value: 42 })
  })

  it('collapses a universe when its header is clicked', async () => {
    render(<LiveView {...defaultProps} />)
    await userEvent.click(screen.getByRole('button', { name: /universe 1/i }))
    expect(screen.queryByText('1-001')).not.toBeInTheDocument()
    expect(screen.getAllByRole('slider')).toHaveLength(512)
  })

  it('shows fixture label for a labeled channel', () => {
    const fixtures = [{ id: 'f1', name: 'Front Wash', channel: 3, universe: 0 as const, type: 'dimmer' as const }]
    render(<LiveView {...defaultProps} fixtures={fixtures} />)
    expect(screen.getByText('Front Wash')).toBeInTheDocument()
  })

  it('names every channel of a multi-channel fixture, and edits the channel label on rename', async () => {
    const onRename = vi.fn()
    const fixtures = [{
      id: 'w', name: 'Wash', channel: 10, universe: 0 as const, type: 'dimmer' as const,
      channels: [
        { id: 'c1', role: 'red' as const, label: 'Red', channel: 10, universe: 0 as const, linked: true },
        { id: 'c2', role: 'green' as const, label: 'Green', channel: 11, universe: 0 as const, linked: true },
      ],
    }]
    render(<LiveView {...defaultProps} fixtures={fixtures} onRename={onRename} />)
    expect(screen.getByText('Red · Wash')).toBeInTheDocument()
    const green = screen.getByText('Green · Wash')
    await userEvent.click(green)
    const input = screen.getByTestId('rename-input') as HTMLInputElement
    expect(input.value).toBe('Green')
  })

  it('gives named channels a menu to delete the fixture or add it back to Custom', async () => {
    const onDeleteFixture = vi.fn()
    const onRestoreFixture = vi.fn()
    const fixtures = [{ id: 'k', name: 'Key', channel: 5, universe: 0 as const, type: 'dimmer' as const, hidden: true }]
    render(<LiveView {...defaultProps} fixtures={fixtures} onDeleteFixture={onDeleteFixture} onRestoreFixture={onRestoreFixture} />)
    expect(screen.getAllByRole('button', { name: /actions$/ })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Channel 1-5 actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Add back to Custom/ }))
    expect(onRestoreFixture).toHaveBeenCalledWith('k')
    await userEvent.click(screen.getByRole('button', { name: 'Channel 1-5 actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Delete fixture/ }))
    expect(onDeleteFixture).toHaveBeenCalledWith('k')
  })
})
