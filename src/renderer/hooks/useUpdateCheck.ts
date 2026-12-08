import { useState, useEffect } from 'react'
import { useApi } from '../api/context'
import type { UpdateStatus } from '../../shared/types'

export type UpdateBanner =
  /** This build can't update itself: link to the release page instead. */
  | { kind: 'link'; version: string; url: string }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'ready'; version: string }

export function isNewer(latest: string, current: string): boolean {
  const l = latest.replace(/^v/, '').split('.').map(Number)
  const c = current.replace(/^v/, '').split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((l[i] ?? 0) > (c[i] ?? 0)) return true
    if ((l[i] ?? 0) < (c[i] ?? 0)) return false
  }
  return false
}

export function bannerFromStatus(status: UpdateStatus): UpdateBanner | null {
  if (status.state === 'downloading') return { kind: 'downloading', version: status.version, percent: status.percent }
  if (status.state === 'ready') return { kind: 'ready', version: status.version }
  return null
}

// The packaged desktop app downloads updates itself (see electron/updater.ts)
// and this hook reports its progress. Builds that can't (web demo, dev) or a
// failed self-update fall back to asking GitHub and linking to the release.
export function useUpdateCheck(currentVersion: string) {
  const api = useApi()
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' })
  const [link, setLink] = useState<UpdateBanner | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    api.getUpdateStatus().then(setStatus).catch(() => setStatus({ state: 'unsupported' }))
    api.onUpdateStatus(setStatus)
  }, [api])

  const needsLink = status.state === 'unsupported' || status.state === 'error'

  useEffect(() => {
    if (!needsLink) return
    fetch('https://api.github.com/repos/bhdoggett/lightz/releases/latest')
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!data?.tag_name || !isNewer(data.tag_name, currentVersion)) return
        setLink({ kind: 'link', version: data.tag_name.replace(/^v/, ''), url: data.html_url })
      })
      .catch(() => {})
  }, [needsLink, currentVersion])

  const banner = bannerFromStatus(status) ?? (needsLink ? link : null)
  return {
    update: dismissed ? null : banner,
    dismiss: () => setDismissed(true),
    install: () => api.installUpdate(),
  }
}
