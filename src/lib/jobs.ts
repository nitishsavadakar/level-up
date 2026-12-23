// Job applications: loaded from Supabase, kept on the device too so the list opens offline.
// Status and my_note are edited here; the other fields come from the import.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

export type Job = {
  id: string
  applied_on: string | null
  company: string
  role: string
  city: string
  mode: string
  status: string
  match: number | null
  contact: string
  email: string
  phone: string
  jd: string
  fit: string
  gaps: string
  link: string
  radar_note: string
  interviews: string
  my_note: string
}

export const STATUSES = ['Applied', 'No reply', 'Interview', 'Interview, then rejected', 'Offer', 'Rejected', 'Withdrawn']

type Patch = Partial<Pick<Job, 'status' | 'my_note'>>

export function useJobs() {
  const { session } = useAuth()
  const userId = session?.user.id
  const cacheKey = userId ? `level-up-jobs:${userId}` : ''
  const [jobs, setJobs] = useState<Job[]>(() => {
    try {
      return cacheKey ? (JSON.parse(localStorage.getItem(cacheKey) ?? '[]') as Job[]) : []
    } catch {
      return []
    }
  })
  const [state, setState] = useState<'loading' | 'ready' | 'offline' | 'error'>('loading')
  const [error, setError] = useState('')

  const keep = useCallback(
    (list: Job[]) => {
      setJobs(list)
      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(list))
    },
    [cacheKey],
  )

  const load = useCallback(async () => {
    if (!userId) return
    if (!navigator.onLine) return setState('offline')
    const { data, error } = await supabase.from('jobs').select('*').order('applied_on', { ascending: false })
    if (error) {
      setError(error.message)
      return setState('error')
    }
    keep(data as Job[])
    setState('ready')
  }, [userId, keep])

  useEffect(() => {
    load()
  }, [load])

  // Change one job on the screen at once, then in the database.
  const update = useCallback(
    async (id: string, patch: Patch) => {
      setJobs((prev) => {
        const next = prev.map((j) => (j.id === id ? { ...j, ...patch } : j))
        if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(next))
        return next
      })
      const { error } = await supabase
        .from('jobs')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) {
        setError(`Not saved: ${error.message}`)
        setState('error')
      }
    },
    [cacheKey],
  )

  return { jobs, state, error, reload: load, update }
}
