import { app, ipcMain, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '../src/shared/types'

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000

// Checks GitHub releases for a newer version (latest-mac.yml), downloads it in
// the background and tells the renderer how far along it is. The renderer
// calls update:install to restart into the new version; if the user never
// does, the update is installed the next time the app quits.
export function initAutoUpdater(getWindow: () => BrowserWindow | null): void {
  let status: UpdateStatus = app.isPackaged ? { state: 'idle' } : { state: 'unsupported' }

  const send = (next: UpdateStatus) => {
    status = next
    getWindow()?.webContents.send('update:status', status)
  }

  ipcMain.handle('update:getStatus', () => status)
  ipcMain.handle('update:install', () => {
    if (status.state === 'ready') autoUpdater.quitAndInstall()
  })

  if (!app.isPackaged) return

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('update-available', (info) => send({ state: 'downloading', version: info.version, percent: 0 }))
  autoUpdater.on('download-progress', (progress) => {
    if (status.state !== 'downloading') return
    send({ ...status, percent: Math.round(progress.percent) })
  })
  autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', version: info.version }))
  autoUpdater.on('error', (err) => {
    console.error('[updater]', err)
    // Keep a finished download usable even if a later background check fails.
    if (status.state !== 'ready') send({ state: 'error', message: err.message })
  })

  const check = () => {
    if (status.state === 'downloading' || status.state === 'ready') return
    autoUpdater.checkForUpdates().catch(() => { /* reported through the 'error' event */ })
  }
  check()
  setInterval(check, CHECK_INTERVAL_MS)
}
