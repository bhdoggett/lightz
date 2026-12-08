import type { Fixture, Config, Scene, SaveSceneArgs, SetChannelArgs, DmxStatus, UpdateSceneArgs, Group, GroupChannelOverride, ShowInfo, FixtureTemplate, UpdateStatus } from './types'

declare global {
  interface Window {
    electronAPI: {
      getConfig: () => Promise<Config>
      setPort: (port: number) => Promise<void>
      setChannel: (args: SetChannelArgs) => Promise<void>
      saveScene: (args: SaveSceneArgs) => Promise<Scene | null>
      loadScene: (id: string) => Promise<void>
      deleteScene: (id: string) => Promise<void>
      updateScene: (args: UpdateSceneArgs) => Promise<Scene | null>
      reorderScenes: (ids: string[]) => Promise<void>
      updateFixture: (fixture: Fixture) => Promise<Fixture>
      deleteFixture: (id: string) => Promise<void>
      saveFixtureTemplate: (template: FixtureTemplate) => Promise<FixtureTemplate[]>
      deleteFixtureTemplate: (id: string) => Promise<FixtureTemplate[]>
      onDmxStatus: (cb: (status: DmxStatus) => void) => void
      onDeviceAutoConnected: (cb: (path: string) => void) => void
      onSceneActivated: (cb: (sceneId: string) => void) => void
      setDevicePath: (path: string) => Promise<void>
      setDmxOutputPort: (port: 0 | 1 | 2) => Promise<void>
      listPorts: () => Promise<string[]>
      saveGroup: (group: Group) => Promise<Group[]>
      deleteGroup: (id: string) => Promise<void>
      reorderGroups: (ids: string[]) => Promise<void>
      reorderFixtureSection(ids: string[]): Promise<void>
      setShowGroupStrip(show: boolean): Promise<void>
      setGroupOverrides: (map: Record<string, GroupChannelOverride>) => Promise<void>
      activateShow: (config: Config) => Promise<void>
      exportShow: () => Promise<boolean>
      exportNamedShow: (name: string) => Promise<boolean>
      importShow: () => Promise<{ config: Config; name: string } | null>
      resetShow: () => Promise<Config>
      listShows: () => Promise<ShowInfo[]>
      saveNamedShow: (name: string) => Promise<ShowInfo[]>
      loadNamedShow: (name: string) => Promise<Config>
      deleteNamedShow: (name: string) => Promise<ShowInfo[]>
      openExternal: (url: string) => Promise<void>
      getUpdateStatus: () => Promise<UpdateStatus>
      installUpdate: () => Promise<void>
      onUpdateStatus: (cb: (status: UpdateStatus) => void) => void

      onMenuNewShow: (cb: () => void) => void
      onMenuSaveShow: (cb: () => void) => void
      onMenuOpenShows: (cb: () => void) => void
      onMenuExportShow: (cb: () => void) => void
      onMenuImportShow: (cb: () => void) => void
      onMenuViewFull: (cb: () => void) => void
      onMenuViewCustom: (cb: () => void) => void
      onMenuAllOff: (cb: () => void) => void
      onMenuOpenSettings: (cb: () => void) => void
      onMenuSaveScene: (cb: () => void) => void
      onMenuAddScene: (cb: () => void) => void
      onMenuAddChannels: (cb: () => void) => void
      onMenuAddFixture: (cb: () => void) => void
      onMenuAddGroup: (cb: () => void) => void
    }
  }
}
