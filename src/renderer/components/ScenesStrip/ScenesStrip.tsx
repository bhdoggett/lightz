import React, { useState, useRef, useEffect } from 'react'
import type { Scene, Group, GroupState } from '../../../shared/types'
import { useDragReorder } from '../../hooks/useDragReorder'
import { makeSceneId, sceneNameTaken } from '../../../shared/slug'
import { RenameWarningModal } from '../RenameWarningModal'
import styles from './ScenesStrip.module.css'

interface SceneDialogProps {
  initialName?: string
  initialFade?: number
  initialGroupStates?: Record<string, GroupState>
  groups: Group[]
  currentGroupStates: Record<string, GroupState>
  otherScenes: Scene[]
  onConfirm: (name: string, fadeDuration: number, groupStates: Record<string, GroupState>) => void
  onDelete?: () => void
  onCancel: () => void
}

function SceneDialog({ initialName = '', initialFade = 0, initialGroupStates, groups, currentGroupStates, otherScenes, onConfirm, onDelete, onCancel }: SceneDialogProps) {
  const [name, setName] = useState(initialName)
  const [fade, setFade] = useState(initialFade)
  const [checkedGroupIds, setCheckedGroupIds] = useState<Set<string>>(
    // New scenes include every group by default; editing keeps the scene's own selection.
    () => new Set(initialGroupStates ? Object.keys(initialGroupStates) : groups.map((g) => g.id))
  )
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => { nameRef.current?.focus() }, [])

  const trimmedName = name.trim()
  const nameTaken = trimmedName.length > 0 && trimmedName !== initialName && sceneNameTaken(trimmedName, otherScenes)

  const toggleGroup = (id: string) => {
    setCheckedGroupIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleConfirm = () => {
    if (!trimmedName || nameTaken) return
    const groupStates: Record<string, GroupState> = {}
    for (const id of checkedGroupIds) {
      // Keep a group's saved state when editing; only newly included groups
      // take the current group state.
      groupStates[id] = initialGroupStates?.[id] ?? currentGroupStates[id] ?? { fader: 100 }
    }
    onConfirm(trimmedName, fade, groupStates)
  }

  return (
    <div className={styles.dialog}>
      <div className={styles.dialogRow}>
        <input
          ref={nameRef}
          placeholder="Scene name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleConfirm()
            if (e.key === 'Escape') onCancel()
          }}
        />
        <label>
          Fade (ms):
          <input
            type="number"
            value={fade}
            min={0}
            step={500}
            onChange={(e) => setFade(Number(e.target.value))}
          />
        </label>
        <button className={styles.confirmBtn} onClick={handleConfirm} disabled={!trimmedName || nameTaken}>
          Save
        </button>
        {onDelete && <button className={styles.deleteBtn} onClick={onDelete}>Delete</button>}
        <button className={styles.cancelBtn} onClick={onCancel}>Cancel</button>
      </div>
      {nameTaken && (
        <span className={styles.nameError}>A scene with this name already exists</span>
      )}
      {groups.length > 0 && (
        <div className={styles.groupSection}>
          <span className={styles.groupSectionLabel}>Include Group Settings</span>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={[styles.groupBtn, checkedGroupIds.has(g.id) ? styles.groupBtnSelected : ''].filter(Boolean).join(' ')}
              aria-pressed={checkedGroupIds.has(g.id)}
              onClick={() => toggleGroup(g.id)}
            >
              <span className={styles.groupSwatch} style={{ color: g.color }} aria-hidden="true">■</span>
              {g.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface Props {
  scenes: Scene[]
  activeSceneId: string | null
  groups: Group[]
  currentGroupStates: Record<string, GroupState>
  companionPort: number
  onActivate: (id: string) => void
  onSave: (name: string, fadeDuration: number, groupStates: Record<string, GroupState>) => void
  onUpdate: (id: string, name: string, fadeDuration: number, groupStates: Record<string, GroupState>) => void
  onDelete: (id: string) => void
  onReorder: (scenes: Scene[]) => void
  saveTrigger?: number
  editTrigger?: number
}

export function ScenesStrip({ scenes, activeSceneId, groups, currentGroupStates, companionPort, onActivate, onSave, onUpdate, onDelete, onReorder, saveTrigger = 0, editTrigger = 0 }: Props) {
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pendingRename, setPendingRename] = useState<{
    id: string
    name: string
    fadeDuration: number
    groupStates: Record<string, GroupState>
    oldId: string
    newId: string
  } | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const { dragId, insertIndex, containerProps, itemProps } = useDragReorder(scenes, onReorder)

  useEffect(() => {
    if (saveTrigger > 0) { setEditing(false); setSaving(true) }
  }, [saveTrigger])

  useEffect(() => {
    if (editTrigger > 0) { setSaving(false); setEditing(true) }
  }, [editTrigger])

  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? null
  const showDialog = editing || saving

  useEffect(() => {
    if (!showDialog) return
    const handleOutside = (e: MouseEvent) => {
      if (stripRef.current && !stripRef.current.contains(e.target as Node)) {
        setSaving(false)
        setEditing(false)
        setPendingRename(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [showDialog])

  return (
    <div ref={stripRef} className={styles.strip}>
      <div className={styles.scenesRow} {...containerProps}>
        {scenes.map((scene, index) => (
          <React.Fragment key={scene.id}>
            {dragId && insertIndex === index && (
              <div className={styles.insertIndicator} aria-hidden="true" />
            )}
            <button
              onClick={() => onActivate(scene.id)}
              className={[
                styles.sceneBtn,
                scene.id === activeSceneId ? styles.active : '',
                scene.id === dragId ? styles.dragging : '',
              ].filter(Boolean).join(' ')}
              aria-pressed={scene.id === activeSceneId}
              {...itemProps(scene.id)}
            >
              {scene.name}
            </button>
          </React.Fragment>
        ))}
        {dragId && insertIndex === scenes.length && (
          <div className={styles.insertIndicator} aria-hidden="true" />
        )}
      </div>

      {showDialog && (
        <div className={styles.popover} onMouseDown={(e) => e.stopPropagation()}>
          {editing && activeScene ? (
            <SceneDialog
              key={activeScene.id}
              initialName={activeScene.name}
              initialFade={activeScene.fadeDuration}
              initialGroupStates={activeScene.groupStates}
              groups={groups}
              currentGroupStates={currentGroupStates}
              otherScenes={scenes.filter((s) => s.id !== activeScene.id)}
              onConfirm={(name, fade, groupStates) => {
                const newId = name === activeScene.name ? activeScene.id : makeSceneId(name)
                if (newId !== activeScene.id) {
                  setPendingRename({ id: activeScene.id, name, fadeDuration: fade, groupStates, oldId: activeScene.id, newId })
                } else {
                  onUpdate(activeScene.id, name, fade, groupStates)
                  setEditing(false)
                }
              }}
              onDelete={() => { onDelete(activeScene.id); setEditing(false) }}
              onCancel={() => setEditing(false)}
            />
          ) : saving ? (
            <SceneDialog
              groups={groups}
              currentGroupStates={currentGroupStates}
              otherScenes={scenes}
              onConfirm={(name, fade, groupStates) => { onSave(name, fade, groupStates); setSaving(false) }}
              onCancel={() => setSaving(false)}
            />
          ) : null}
        </div>
      )}

      {pendingRename && (
        <div className={styles.renameWarningLayer}>
          <RenameWarningModal
            oldUrl={`http://localhost:${companionPort}/scenes/${pendingRename.oldId}/activate`}
            newUrl={`http://localhost:${companionPort}/scenes/${pendingRename.newId}/activate`}
            onAccept={() => {
              onUpdate(pendingRename.id, pendingRename.name, pendingRename.fadeDuration, pendingRename.groupStates)
              setPendingRename(null)
              setEditing(false)
            }}
            onCancel={() => setPendingRename(null)}
          />
        </div>
      )}
    </div>
  )
}
