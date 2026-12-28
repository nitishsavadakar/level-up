// All learning content in one place: the bundled Markdown files plus my private rows from Supabase
// (table content_items, readable only after login). A private row with the same id replaces the
// bundled one, which is also how editing works: saving a topic or step writes my own copy.
// Rows are kept on the device too, so the app still opens offline.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import { bundledProjects, bundledTopics, bundledTracks, type Project, type Topic, type Track } from './content'

type Kind = 'track' | 'topic' | 'project' | 'map'
type Row = { id: string; kind: Kind; sort: number; data: unknown }
export type MapNode = {
  id: string; title: string; sub: string; kind: 'ai' | 'code' | 'human' | 'check'; weeks: number[]; note: string
  learn: { name: string; what: string }[]
  steps: { id: string; n: string; title: string }[]
}

type LibraryApi = {
  tracks: Track[]
  projects: Project[]
  ready: boolean
  error: string
  findTopic: (slug: string) => Topic | undefined
  findProject: (slug: string) => Project | undefined
  mapFor: (slug: string) => MapNode[] | undefined
  saveTopic: (t: Topic) => Promise<string>
  saveProject: (p: Project) => Promise<string>
}

const LibraryContext = createContext<LibraryApi | null>(null)
const cacheKey = (uid: string) => `level-up-content:${uid}`

function readCache(uid: string | null): Row[] {
  if (!uid) return []
  try {
    return JSON.parse(localStorage.getItem(cacheKey(uid)) ?? '[]') as Row[]
  } catch {
    return []
  }
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id ?? null
  const [rows, setRows] = useState<Row[]>(() => readCache(uid))
  const [ready, setReady] = useState(rows.length > 0)
  const [error, setError] = useState('')

  const keep = useCallback(
    (next: Row[]) => {
      setRows(next)
      if (uid) localStorage.setItem(cacheKey(uid), JSON.stringify(next))
    },
    [uid],
  )

  useEffect(() => {
    if (!uid || !navigator.onLine) return setReady(true)
    supabase
      .from('content_items')
      .select('id, kind, sort, data')
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else keep((data ?? []) as Row[])
        setReady(true)
      })
  }, [uid, keep])

  const merged = useMemo(() => {
    const byKind = (k: Kind) => rows.filter((r) => r.kind === k)
    const topicMap = new Map(bundledTopics.map((t) => [t.id, t]))
    for (const r of byKind('topic')) topicMap.set(r.id, { ...(r.data as Topic), id: r.id })
    const trackMap = new Map(bundledTracks.map((t) => [t.id, t]))
    for (const r of byKind('track')) {
      const d = r.data as { id: string; title: string; description?: string }
      trackMap.set(d.id, { id: d.id, title: d.title, description: d.description ?? '', sort: r.sort })
    }
    const topics = [...topicMap.values()]
    const tracks: Track[] = [...trackMap.values()]
      .sort((a, b) => a.sort - b.sort)
      .map((t) => ({ ...t, topics: topics.filter((x) => x.track === t.id).sort((a, b) => a.order - b.order) }))
    const projectMap = new Map(bundledProjects.map((p) => [p.slug, p]))
    for (const r of byKind('project')) {
      const p = r.data as Project
      projectMap.set(p.slug, p)
    }
    const projects = [...projectMap.values()].sort((a, b) => a.order - b.order)
    const maps = new Map(byKind('map').map((r) => [r.id.replace(/^map:/, ''), r.data as MapNode[]]))
    return { topics, tracks, projects, maps }
  }, [rows])

  const upsert = useCallback(
    async (row: Row) => {
      const { error } = await supabase.from('content_items').upsert({ ...row, updated_at: new Date().toISOString() })
      if (error) return navigator.onLine ? error.message : 'You are offline. Try again when online.'
      keep([...rows.filter((r) => r.id !== row.id), row])
      return ''
    },
    [rows, keep],
  )

  const api = useMemo<LibraryApi>(
    () => ({
      tracks: merged.tracks,
      projects: merged.projects,
      ready,
      error,
      findTopic: (slug) => merged.topics.find((t) => t.slug === slug),
      findProject: (slug) => merged.projects.find((p) => p.slug === slug),
      mapFor: (slug) => merged.maps.get(slug),
      saveTopic: (t) => upsert({ id: t.id, kind: 'topic', sort: t.order, data: t }),
      saveProject: (p) => upsert({ id: `project:${p.slug}`, kind: 'project', sort: p.order, data: p }),
    }),
    [merged, ready, error, upsert],
  )

  return <LibraryContext.Provider value={api}>{children}</LibraryContext.Provider>
}

export function useLibrary(): LibraryApi {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider')
  return ctx
}
