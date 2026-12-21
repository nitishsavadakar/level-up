// Progress ("done") and notes, kept in two places:
//   1. on the device (localStorage), so the app works offline and opens instantly
//   2. in Supabase, so laptop and phone show the same data
// Every change goes into a small "outbox" first. The outbox is sent whenever the device is online.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

type Change =
  | { table: 'progress'; item_id: string; done: boolean; updated_at: string }
  | { table: 'notes'; item_id: string; body: string; updated_at: string }

type Stored = {
  progress: Record<string, boolean>
  notes: Record<string, string>
  outbox: Record<string, Change> // key "table|item_id": only the latest change per item is kept
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error'

type DataApi = {
  progress: Record<string, boolean>
  notes: Record<string, string>
  status: SyncStatus
  pending: number
  setDone: (itemId: string, done: boolean) => void
  saveNote: (itemId: string, body: string) => void
}

const DataContext = createContext<DataApi | null>(null)

const empty: Stored = { progress: {}, notes: {}, outbox: {} }

function storageKey(userId: string) {
  // Old app name kept on purpose: changing this key would hide data already saved on the device.
  return `learning-hub:${userId}`
}

function load(userId: string): Stored {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    return raw ? { ...empty, ...JSON.parse(raw) } : empty
  } catch {
    return empty
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  // Start from the copy saved on this device (App remounts this provider when the user changes).
  const [data, setData] = useState<Stored>(() => (userId ? load(userId) : empty))
  const [status, setStatus] = useState<SyncStatus>(navigator.onLine ? 'syncing' : 'offline')
  const dataRef = useRef(data) // the latest data, for flush() to read
  useEffect(() => {
    dataRef.current = data
  }, [data])

  // Save to the device on every change.
  const update = useCallback(
    (fn: (d: Stored) => Stored) => {
      setData((prev) => {
        const next = fn(prev)
        if (userId) localStorage.setItem(storageKey(userId), JSON.stringify(next))
        return next
      })
    },
    [userId],
  )

  // Send the outbox to Supabase.
  const flush = useCallback(async () => {
    if (!userId) return
    if (!navigator.onLine) return setStatus('offline')
    const changes = Object.values(dataRef.current.outbox)
    if (changes.length === 0) return setStatus('synced')
    setStatus('syncing')
    const progressRows = changes
      .filter((c) => c.table === 'progress')
      .map((c) => ({ user_id: userId, item_id: c.item_id, done: (c as { done: boolean }).done, updated_at: c.updated_at }))
    const noteRows = changes
      .filter((c) => c.table === 'notes')
      .map((c) => ({ user_id: userId, item_id: c.item_id, body: (c as { body: string }).body, updated_at: c.updated_at }))
    const results = await Promise.all([
      progressRows.length ? supabase.from('progress').upsert(progressRows) : Promise.resolve({ error: null }),
      noteRows.length ? supabase.from('notes').upsert(noteRows) : Promise.resolve({ error: null }),
    ])
    if (results.some((r) => r.error)) return setStatus('error')
    // Remove only what was sent; a change made meanwhile stays in the outbox.
    update((d) => {
      const outbox = { ...d.outbox }
      for (const c of changes) {
        const key = `${c.table}|${c.item_id}`
        if (outbox[key]?.updated_at === c.updated_at) delete outbox[key]
      }
      return { ...d, outbox }
    })
    setStatus('synced')
  }, [userId, update])

  // Download everything from Supabase; local unsent changes win over the server copy.
  const pull = useCallback(async () => {
    if (!userId || !navigator.onLine) return
    const [p, n] = await Promise.all([
      supabase.from('progress').select('item_id, done'),
      supabase.from('notes').select('item_id, body'),
    ])
    if (p.error || n.error) return setStatus('error')
    update((d) => {
      const progress: Record<string, boolean> = {}
      const notes: Record<string, string> = {}
      for (const row of p.data) progress[row.item_id] = row.done
      for (const row of n.data) notes[row.item_id] = row.body
      for (const c of Object.values(d.outbox)) {
        if (c.table === 'progress') progress[c.item_id] = c.done
        else notes[c.item_id] = c.body
      }
      return { ...d, progress, notes }
    })
  }, [userId, update])

  // On login: sync with the server, and again whenever the app comes back online or into view.
  useEffect(() => {
    if (!userId) return
    const sync = () => flush().then(pull)
    sync()
    const onOnline = () => sync()
    const onOffline = () => setStatus('offline')
    const onVisible = () => document.visibilityState === 'visible' && sync()
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, flush, pull])

  // Notes are sent after a short pause in typing, not on every key.
  const timer = useRef<number | undefined>(undefined)
  const scheduleFlush = useCallback(
    (delay: number) => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => flush(), delay)
    },
    [flush],
  )

  const setDone = useCallback(
    (itemId: string, done: boolean) => {
      const change: Change = { table: 'progress', item_id: itemId, done, updated_at: new Date().toISOString() }
      update((d) => ({
        ...d,
        progress: { ...d.progress, [itemId]: done },
        outbox: { ...d.outbox, [`progress|${itemId}`]: change },
      }))
      scheduleFlush(50)
    },
    [update, scheduleFlush],
  )

  const saveNote = useCallback(
    (itemId: string, body: string) => {
      const change: Change = { table: 'notes', item_id: itemId, body, updated_at: new Date().toISOString() }
      update((d) => ({
        ...d,
        notes: { ...d.notes, [itemId]: body },
        outbox: { ...d.outbox, [`notes|${itemId}`]: change },
      }))
      scheduleFlush(1000)
    },
    [update, scheduleFlush],
  )

  const api = useMemo<DataApi>(
    () => ({
      progress: data.progress,
      notes: data.notes,
      status,
      pending: Object.keys(data.outbox).length,
      setDone,
      saveNote,
    }),
    [data, status, setDone, saveNote],
  )

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>
}

export function useData(): DataApi {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

// Share of items marked done, 0–100.
export function percentDone(ids: string[], progress: Record<string, boolean>): number {
  if (ids.length === 0) return 0
  return Math.round((ids.filter((id) => progress[id]).length / ids.length) * 100)
}
