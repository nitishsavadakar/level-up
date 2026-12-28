// German practice data: lessons (from my practice book, editable) and my answers.
// Both live in private Supabase tables. A copy stays on the device, and answers written offline
// wait in an outbox until the device is online again.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

export type Sentence = { id: string; en: string; de: string }
export type Word = { de: string; forms: string; en: string }
export type LessonData = {
  meta?: string
  grammar?: string[]
  words?: Word[]
  turn?: string
  speak?: string[]
  body?: string // grammar boxes
  sentences?: Sentence[]
  task?: string // drills
  tips?: string[]
  examples?: { tense: string; de: string; en: string }[]
}
export type Lesson = { id: string; kind: 'lesson' | 'box' | 'drill'; level: string; sort: number; title: string; data: LessonData }
export type Mode = 'practice' | 'test' | 'review' | 'drill'
export type Attempt = {
  id: string
  lesson_id: string
  sentence_id: string
  mode: Mode
  prompt: string
  answer: string
  correct: boolean | null
  feedback: string
  created_at: string
}

const LESSONS = (u: string) => `level-up-german-lessons:${u}`
const ATTEMPTS = (u: string) => `level-up-german-attempts:${u}`
const OUTBOX = (u: string) => `level-up-german-outbox:${u}`

type Op = { op: 'upsert'; row: Attempt } | { op: 'delete'; id: string }

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function useGerman() {
  const { session } = useAuth()
  const uid = session?.user.id ?? ''
  const [lessons, setLessons] = useState<Lesson[]>(() => (uid ? read(LESSONS(uid), []) : []))
  const [attempts, setAttempts] = useState<Attempt[]>(() => (uid ? read(ATTEMPTS(uid), []) : []))
  const [loading, setLoading] = useState(lessons.length === 0)
  const [error, setError] = useState('')
  const busy = useRef(false)

  const keepLessons = useCallback((l: Lesson[]) => {
    setLessons(l)
    if (uid) localStorage.setItem(LESSONS(uid), JSON.stringify(l))
  }, [uid])
  const keepAttempts = useCallback((a: Attempt[]) => {
    setAttempts(a)
    if (uid) localStorage.setItem(ATTEMPTS(uid), JSON.stringify(a))
  }, [uid])

  // Send answers saved offline.
  const flush = useCallback(async () => {
    if (!uid || !navigator.onLine || busy.current) return
    const ops = read<Op[]>(OUTBOX(uid), [])
    if (!ops.length) return
    busy.current = true
    const left: Op[] = []
    for (const o of ops) {
      const { error } = o.op === 'upsert'
        ? await supabase.from('german_attempts').upsert(o.row)
        : await supabase.from('german_attempts').delete().eq('id', o.id)
      if (error) left.push(o)
    }
    localStorage.setItem(OUTBOX(uid), JSON.stringify(left))
    busy.current = false
  }, [uid])

  const load = useCallback(async () => {
    if (!uid || !navigator.onLine) return setLoading(false)
    await flush()
    const [l, a] = await Promise.all([
      supabase.from('german_lessons').select('id, kind, level, sort, title, data').order('sort'),
      supabase.from('german_attempts').select('id, lesson_id, sentence_id, mode, prompt, answer, correct, feedback, created_at').order('created_at', { ascending: false }).limit(5000),
    ])
    if (l.error || a.error) setError((l.error ?? a.error)!.message)
    else {
      keepLessons(l.data as Lesson[])
      // keep answers that are still waiting in the outbox
      const pending = read<Op[]>(OUTBOX(uid), []).flatMap((o) => (o.op === 'upsert' ? [o.row] : []))
      const ids = new Set(pending.map((p) => p.id))
      keepAttempts([...pending, ...(a.data as Attempt[]).filter((x) => !ids.has(x.id))])
    }
    setLoading(false)
  }, [uid, flush, keepLessons, keepAttempts])

  useEffect(() => {
    load()
    const on = () => flush()
    window.addEventListener('online', on)
    return () => window.removeEventListener('online', on)
  }, [load, flush])

  const queue = useCallback((op: Op) => {
    const ops = read<Op[]>(OUTBOX(uid), [])
    localStorage.setItem(OUTBOX(uid), JSON.stringify([...ops, op]))
    flush()
  }, [uid, flush])

  const saveAttempt = useCallback((a: Omit<Attempt, 'id' | 'created_at'> & { id?: string; created_at?: string }) => {
    const row: Attempt = { ...a, id: a.id ?? crypto.randomUUID(), created_at: a.created_at ?? new Date().toISOString() }
    setAttempts((prev) => {
      const next = [row, ...prev.filter((x) => x.id !== row.id)]
      localStorage.setItem(ATTEMPTS(uid), JSON.stringify(next))
      return next
    })
    queue({ op: 'upsert', row })
    return row
  }, [uid, queue])

  const deleteAttempt = useCallback((id: string) => {
    setAttempts((prev) => {
      const next = prev.filter((x) => x.id !== id)
      localStorage.setItem(ATTEMPTS(uid), JSON.stringify(next))
      return next
    })
    queue({ op: 'delete', id })
  }, [uid, queue])

  const saveLesson = useCallback(async (l: Lesson) => {
    const { error } = await supabase.from('german_lessons').upsert({ ...l, updated_at: new Date().toISOString() })
    if (error) return navigator.onLine ? error.message : 'You are offline. Try again when online.'
    keepLessons(lessons.map((x) => (x.id === l.id ? l : x)))
    return ''
  }, [lessons, keepLessons])

  // Latest answer per sentence (key "lesson|sentence").
  const latest = useMemo(() => {
    const m = new Map<string, Attempt>()
    for (const a of attempts) if (a.mode !== 'drill' && a.correct !== null && !m.has(`${a.lesson_id}|${a.sentence_id}`)) m.set(`${a.lesson_id}|${a.sentence_id}`, a)
    return m
  }, [attempts])

  return { lessons, attempts, latest, loading, error, reload: load, saveAttempt, deleteAttempt, saveLesson }
}

export type German = ReturnType<typeof useGerman>

// ── Comparing my answer with the book answer ────────────────────────────────
export type Part = { text: string; kind: 'same' | 'missing' | 'extra' }

const words = (s: string) => s.match(/[\p{L}\p{N}'’-]+/gu) ?? []
const norm = (w: string) => w.toLowerCase().replace(/’/g, "'")

// Word-level comparison (longest common subsequence): words in both, missing from mine, or extra in mine.
export function compare(mine: string, model: string): { model: Part[]; mine: Part[]; exact: boolean; caseOnly: boolean } {
  const a = words(mine)
  const b = words(model)
  const n = a.length
  const m = b.length
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = norm(a[i]) === norm(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const mineParts: Part[] = []
  const modelParts: Part[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (norm(a[i]) === norm(b[j])) {
      mineParts.push({ text: a[i], kind: 'same' })
      modelParts.push({ text: b[j], kind: 'same' })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) mineParts.push({ text: a[i++], kind: 'extra' })
    else modelParts.push({ text: b[j++], kind: 'missing' })
  }
  while (i < n) mineParts.push({ text: a[i++], kind: 'extra' })
  while (j < m) modelParts.push({ text: b[j++], kind: 'missing' })
  const sameWords = a.length === b.length && a.every((w, k) => norm(w) === norm(b[k]))
  const exact = sameWords && a.every((w, k) => w === b[k])
  return { model: modelParts, mine: mineParts, exact, caseOnly: sameWords && !exact }
}

// ── AI check (server function /api/check-german, uses my Gemini key on Vercel) ──
export type AiResult = { correct: boolean; corrected: string; explanation: string }

export async function askAi(input: { en: string; model: string; answer: string; level: string; task?: string }): Promise<AiResult> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Log in again first.')
  if (!navigator.onLine) throw new Error('You are offline. The AI check needs internet.')
  const res = await fetch('/api/check-german', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `The AI check failed (${res.status}).`)
  return body as AiResult
}

// ── Quick test: 2 sentences from each unit of 5 lessons ─────────────────────
export function testItems(lessons: Lesson[]) {
  const ls = lessons.filter((l) => l.kind === 'lesson').sort((a, b) => a.sort - b.sort)
  const out: { lesson: Lesson; sentence: Sentence; unit: number }[] = []
  for (let u = 0; u * 5 < ls.length; u++) {
    const unit = ls.slice(u * 5, u * 5 + 5)
    for (const l of [unit[1], unit[3]].filter(Boolean)) {
      // the longest real sentence (not a short dialogue line), up to about 120 characters
      const s = (l.data.sentences ?? []).filter((x) => !/^[\p{L} ]{2,20}:/u.test(x.en))
      const pick = [...s].filter((x) => x.en.length <= 120).sort((a, b) => b.en.length - a.en.length)[0] ?? s[0]
      if (pick) out.push({ lesson: l, sentence: pick, unit: u })
    }
  }
  return out
}
