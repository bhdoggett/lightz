import { describe, it, expect } from 'vitest'
import { isNewer, bannerFromStatus } from './useUpdateCheck'

describe('isNewer', () => {
  it('compares major, minor and patch numerically', () => {
    expect(isNewer('v0.2.13', '0.2.12')).toBe(true)
    expect(isNewer('0.10.0', '0.9.9')).toBe(true)
    expect(isNewer('0.2.12', '0.2.12')).toBe(false)
    expect(isNewer('0.2.11', '0.2.12')).toBe(false)
  })
})

describe('bannerFromStatus', () => {
  it('shows download progress', () => {
    expect(bannerFromStatus({ state: 'downloading', version: '0.3.0', percent: 42 }))
      .toEqual({ kind: 'downloading', version: '0.3.0', percent: 42 })
  })

  it('offers a restart once the update is downloaded', () => {
    expect(bannerFromStatus({ state: 'ready', version: '0.3.0' })).toEqual({ kind: 'ready', version: '0.3.0' })
  })

  it('shows nothing while idle, unsupported or failed', () => {
    expect(bannerFromStatus({ state: 'idle' })).toBeNull()
    expect(bannerFromStatus({ state: 'unsupported' })).toBeNull()
    expect(bannerFromStatus({ state: 'error', message: 'offline' })).toBeNull()
  })
})
