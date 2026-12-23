// Fitness data: plans (workouts, nutrition) and logs (lifts, runs, body weight).
// Everything lives in Supabase; a copy is kept on the device so the plans open offline.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

export type Group = 'workout' | 'nutrition'

export type Item = {
  id: string
  grp: Group
  plan: string
  plan_sort: number // position of the plan in the list (same for all its rows)
  section: string
  sort: number
  name: string
  target: string
  note: string
}

export type Lift = {
  id: string
  logged_on: string
  exercise: string
  sets: number | null
  reps: number | null
  weight_kg: number | null
  distance_km: number | null
  minutes: number | null
  note: string
}

export type Weigh = { id: string; logged_on: string; weight_kg: number; note: string }

type LoadState = 'loading' | 'ready' | 'offline' | 'error'

// Load one table for the logged-in user, keep a copy on the device, and allow reloading.
function useTable<T>(table: string, order: { column: string; ascending: boolean }[]) {
  const { session } = useAuth()
  const userId = session?.user.id
  const cacheKey = userId ? `level-up-${table}:${userId}` : ''
  const [rows, setRows] = useState<T[]>(() => {
    try {
      return cacheKey ? (JSON.parse(localStorage.getItem(cacheKey) ?? '[]') as T[]) : []
    } catch {
      return []
    }
  })
  const [state, setState] = useState<LoadState>('loading')
  const [error, setError] = useState('')
  const orderKey = JSON.stringify(order)

  const keep = useCallback(
    (list: T[]) => {
      setRows(list)
      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(list))
    },
    [cacheKey],
  )

  const load = useCallback(async () => {
    if (!userId) return
    if (!navigator.onLine) return setState('offline')
    let query = supabase.from(table).select('*')
    for (const o of JSON.parse(orderKey) as typeof order) query = query.order(o.column, { ascending: o.ascending })
    const { data, error } = await query
    if (error) {
      setError(error.message)
      return setState('error')
    }
    keep(data as T[])
    setState('ready')
  }, [userId, table, orderKey, keep])

  useEffect(() => {
    load()
  }, [load])

  return { rows, keep, state, error, setError, setState, reload: load }
}

// Plans: edited as a draft on screen, written to the database with "Save changes".
export function usePlans() {
  const t = useTable<Item>('fitness_items', [
    { column: 'plan', ascending: true },
    { column: 'sort', ascending: true },
  ])

  // changed = rows that are new or edited; removed = ids of deleted rows.
  const save = useCallback(
    async (all: Item[], changed: Item[], removed: string[]) => {
      if (!navigator.onLine) return 'You are offline. Changes are not saved yet.'
      if (changed.length) {
        const { error } = await supabase
          .from('fitness_items')
          .upsert(changed.map((i) => ({ ...i, updated_at: new Date().toISOString() })))
        if (error) return error.message
      }
      if (removed.length) {
        const { error } = await supabase.from('fitness_items').delete().in('id', removed)
        if (error) return error.message
      }
      t.keep(all)
      return ''
    },
    [t],
  )

  // Put the plans of one group in this order (first = 0).
  const saveOrder = useCallback(
    async (grp: Group, names: string[]) => {
      if (!navigator.onLine) return 'You are offline. The order is not saved yet.'
      for (const [i, name] of names.entries()) {
        const { error } = await supabase.from('fitness_items').update({ plan_sort: i }).eq('grp', grp).eq('plan', name)
        if (error) return error.message
      }
      t.keep(t.rows.map((r) => (r.grp === grp && names.includes(r.plan) ? { ...r, plan_sort: names.indexOf(r.plan) } : r)))
      return ''
    },
    [t],
  )

  return { items: t.rows, state: t.state, error: t.error, reload: t.reload, save, saveOrder }
}

// Logs: each entry is saved at once.
export function useLog<T extends { id: string; logged_on: string }>(table: 'workout_log' | 'body_log') {
  const t = useTable<T>(table, [
    { column: 'logged_on', ascending: false },
    { column: 'created_at', ascending: false },
  ])

  const add = useCallback(
    async (entry: Omit<T, 'id'>) => {
      const { data, error } = await supabase.from(table).insert(entry as Record<string, unknown>).select().single()
      if (error) return error.message
      t.keep([data as T, ...t.rows].sort((a, b) => b.logged_on.localeCompare(a.logged_on)))
      return ''
    },
    [t, table],
  )

  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) return error.message
      t.keep(t.rows.filter((r) => r.id !== id))
      return ''
    },
    [t, table],
  )

  return { rows: t.rows, state: t.state, error: t.error, reload: t.reload, add, remove }
}

export function newId(): string {
  return crypto.randomUUID()
}

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ── Set log: one row per exercise per session, up to 5 sets ──────────────────
export type SetEntry = { kg: number | null; reps: number | null }
export type SetRow = {
  id: string
  logged_on: string
  session: string
  sort: number
  exercise: string
  sets: SetEntry[]
  remark: string
}

export const SET_COUNT = 5

export function useSetLog() {
  const t = useTable<SetRow>('set_log', [
    { column: 'logged_on', ascending: false },
    { column: 'sort', ascending: true },
  ])

  // Replace everything logged for this date + session with these rows (so a session can be edited later).
  const saveSession = useCallback(
    async (date: string, session: string, rows: Omit<SetRow, 'id' | 'logged_on' | 'session'>[]) => {
      if (!navigator.onLine) return 'You are offline. The session is not saved yet.'
      const del = await supabase.from('set_log').delete().eq('logged_on', date).eq('session', session)
      if (del.error) return del.error.message
      const payload = rows.map((r, i) => ({ ...r, sort: i, logged_on: date, session }))
      let saved: SetRow[] = []
      if (payload.length) {
        const { data, error } = await supabase.from('set_log').insert(payload).select()
        if (error) return error.message
        saved = data as SetRow[]
      }
      const others = t.rows.filter((r) => !(r.logged_on === date && r.session === session))
      t.keep([...saved, ...others].sort((a, b) => b.logged_on.localeCompare(a.logged_on) || a.sort - b.sort))
      return ''
    },
    [t],
  )

  return { rows: t.rows, state: t.state, error: t.error, reload: t.reload, saveSession }
}

// Estimated one-rep max (Epley formula): a fair way to compare sets with different reps.
export function e1rm(s: SetEntry): number {
  if (!s.kg || !s.reps || s.reps <= 0) return 0
  return s.reps === 1 ? s.kg : s.kg * (1 + s.reps / 30)
}

export type SessionStat = { date: string; best: number; topKg: number; topReps: number; volume: number; reps: number }

// One point per date for an exercise: best estimated max, heaviest set, total volume and total reps.
export function exerciseHistory(rows: SetRow[], exercise: string): SessionStat[] {
  const key = exercise.trim().toLowerCase()
  const byDate = new Map<string, SessionStat>()
  for (const r of rows) {
    if (r.exercise.trim().toLowerCase() !== key) continue
    const s = byDate.get(r.logged_on) ?? { date: r.logged_on, best: 0, topKg: 0, topReps: 0, volume: 0, reps: 0 }
    for (const set of r.sets ?? []) {
      const kg = set.kg ?? 0
      const reps = set.reps ?? 0
      s.best = Math.max(s.best, e1rm(set))
      if (kg > s.topKg || (kg === s.topKg && reps > s.topReps)) {
        s.topKg = kg
        s.topReps = reps
      }
      s.volume += kg * reps
      s.reps += reps
    }
    byDate.set(r.logged_on, s)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export type Rating = { label: string; tone: 'ok' | 'warn' | 'flat' | 'new'; change: number | null; text: string }

// Compare the latest session with the average of the 3 before it.
// Uses the estimated max when weights are logged, otherwise total reps (body-weight moves).
export function rateExercise(history: SessionStat[]): Rating {
  if (history.length < 2) return { label: 'New', tone: 'new', change: null, text: 'Log it once more to see a trend.' }
  const metric = (s: SessionStat) => (history.some((h) => h.best > 0) ? s.best : s.reps)
  const last = metric(history[history.length - 1])
  const prev = history.slice(-4, -1).map(metric)
  const base = prev.reduce((a, b) => a + b, 0) / prev.length
  if (!base) return { label: 'New', tone: 'new', change: null, text: 'Log it once more to see a trend.' }
  const change = ((last - base) / base) * 100
  if (change >= 2) return { label: 'Improving', tone: 'ok', change, text: 'Progressive overload is working. Keep adding a little weight or a rep.' }
  if (change <= -3) return { label: 'Dropping', tone: 'warn', change, text: 'Lower than before. Check sleep, food and recovery, or take an easy week.' }
  return { label: 'Steady', tone: 'flat', change, text: 'Holding level. Try +1 rep on each set or +2.5 kg next time.' }
}
