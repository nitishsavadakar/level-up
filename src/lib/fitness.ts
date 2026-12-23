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

  return { items: t.rows, state: t.state, error: t.error, reload: t.reload, save }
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
