import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LightInspector } from './LightInspector'
import type { Fixture } from '../../../shared/types'

const front: Fixture = { id: 'd1', name: 'Front Wash', channel: 1, universe: 0, type: 'dimmer' }
const back: Fixture = { id: 'd2', name: 'Back Wash', channel: 2, universe: 0, type: 'dimmer' }
const par: Fixture = {
  id: 'p1', name: 'RGB Par', channel: 10, universe: 0, type: 'dimmer',
  channels: [
    { id: 'r', role: 'red', label: 'Red', channel: 10, universe: 0, linked: true },
    { id: 'g', role: 'green', label: 'Green', channel: 11, universe: 0, linked: true },
    { id: 'b', role: 'blue', label: 'Blue', channel: 12, universe: 0, linked: true },
  ],
}
const read = (map: Record<number, number>) => (_u: 0 | 1, ch: number) => map[ch] ?? 0

describe('LightInspector', () => {
  it('sets the brightness of a single light', () => {
    const onSetChannels = vi.fn()
    render(<LightInspector fixtures={[front]} getChannel={read({ 1: 0 })} onSetChannels={onSetChannels} onClose={vi.fn()} />)
    expect(screen.getByText('Front Wash')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Brightness'), { target: { value: '200' } })
    expect(onSetChannels).toHaveBeenCalledWith([{ universe: 0, channel: 1, value: 200 }])
  })

  it('sets every selected light with one control', async () => {
    const onSetChannels = vi.fn()
    render(<LightInspector fixtures={[front, back]} getChannel={read({})} onSetChannels={onSetChannels} onClose={vi.fn()} />)
    expect(screen.getByText('2 lights')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Full' }))
    expect(onSetChannels).toHaveBeenCalledWith([
      { universe: 0, channel: 1, value: 255 },
      { universe: 0, channel: 2, value: 255 },
    ])
  })

  it('shows colour and each channel for one colour light', () => {
    const onSetChannels = vi.fn()
    render(<LightInspector fixtures={[par]} getChannel={read({ 10: 255 })} onSetChannels={onSetChannels} onClose={vi.fn()} />)
    expect(screen.getByLabelText('Colour')).toHaveValue('#ff0000')
    fireEvent.change(screen.getByLabelText('Green'), { target: { value: '90' } })
    expect(onSetChannels).toHaveBeenCalledWith([{ universe: 0, channel: 11, value: 90 }])
  })

  it('keeps a colour light’s colour through Off and back to Full', async () => {
    const levels: Record<number, number> = { 10: 200, 11: 100, 12: 0 }
    const balances = {}
    const getChannel = (_u: 0 | 1, ch: number) => levels[ch] ?? 0
    const apply = (changes: { channel: number; value: number }[]) => {
      for (const c of changes) levels[c.channel] = c.value
    }
    const { rerender } = render(
      <LightInspector fixtures={[par]} getChannel={getChannel} onSetChannels={apply} onClose={vi.fn()} balances={balances} />
    )
    await userEvent.click(screen.getByRole('button', { name: 'Off' }))
    expect(levels).toEqual({ 10: 0, 11: 0, 12: 0 })
    // A fresh panel, as after closing and reopening it.
    rerender(<LightInspector fixtures={[par]} getChannel={(u, ch) => getChannel(u, ch)} onSetChannels={apply} onClose={vi.fn()} balances={balances} />)
    await userEvent.click(screen.getByRole('button', { name: 'Full' }))
    expect(levels).toEqual({ 10: 255, 11: 128, 12: 0 })
  })

  it('hides colour when a selected light has none', () => {
    render(<LightInspector fixtures={[par, front]} getChannel={read({})} onSetChannels={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByLabelText('Colour')).not.toBeInTheDocument()
  })
})
