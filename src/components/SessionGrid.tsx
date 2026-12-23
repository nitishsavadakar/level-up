// A gym day as one live spreadsheet: each exercise shows my CURRENT kg × reps for 5 sets and a remark.
// I change the numbers when I go up or down and press Save. Behind the scenes every change is kept with
// today's date, so the Progress tab can show the trend; unchanged exercises keep their older date.
import { useMemo, useState } from 'react'
import { SET_COUNT, newId, today, type Item, type SetRow } from '../lib/fitness'

type Cell = { kg: string; reps: string }
type Line = {
  key: string
  exercise: string
  sets: Cell[]
  remark: string
  since: string | null // date of the numbers shown (null = never saved)
  loaded: string // the numbers as loaded, to see what changed
}

export const GRID_SECTION = 'Exercises'

const emptySets = (): Cell[] => Array.from({ length: SET_COUNT }, () => ({ kg: '', reps: '' }))
const snapshot = (sets: Cell[], remark: string) => JSON.stringify([sets.map((c) => [c.kg.trim(), c.reps.trim()]), remark.trim()])
const blankLine = (exercise = ''): Line => {
  const sets = emptySets()
  return { key: newId(), exercise, sets, remark: '', since: null, loaded: snapshot(sets, '') }
}
const toNum = (v: string) => {
  const n = Number(v.trim().replace(',', '.'))
  return v.trim() === '' || !Number.isFinite(n) ? null : n
}
const show = (n: number | null | undefined) => (n == null ? '' : String(n))
const lower = (x: string) => x.trim().toLowerCase()

function formatDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// A plan is shown as a grid when it is a plain list of exercises (like "Push day").
export function isGridPlan(items: Item[]) {
  return items.length > 0 && items.every((i) => i.section === GRID_SECTION)
}

// The latest numbers for an exercise: from this day first, otherwise from any day.
function latestFor(rows: SetRow[], exercise: string, plan: string | null): SetRow | undefined {
  const mine = rows.filter((r) => lower(r.exercise) === lower(exercise))
  const pick = (list: SetRow[]) => [...list].sort((a, b) => b.logged_on.localeCompare(a.logged_on))[0]
  return pick(mine.filter((r) => r.session === plan)) ?? pick(mine)
}

function lineFrom(exercise: string, r: SetRow | undefined): Line {
  if (!r) return blankLine(exercise)
  const sets = Array.from({ length: SET_COUNT }, (_, i) => ({ kg: show(r.sets?.[i]?.kg), reps: show(r.sets?.[i]?.reps) }))
  return { key: newId(), exercise, sets, remark: r.remark, since: r.logged_on, loaded: snapshot(sets, r.remark) }
}

type Props = {
  plan: string | null // null = a new gym day, named in the grid
  items: Item[] // all fitness items
  savePlans: (all: Item[], changed: Item[], removed: string[]) => Promise<string>
  setRows: SetRow[]
  saveSession: (date: string, session: string, rows: Omit<SetRow, 'id' | 'logged_on' | 'session'>[]) => Promise<string>
  onSaved: (name: string) => void
}

export function DayGrid({ plan, items, savePlans, setRows, saveSession, onSaved }: Props) {
  const [name, setName] = useState(plan ?? '')
  const [lines, setLines] = useState<Line[]>(() => {
    const names = items
      .filter((i) => i.grp === 'workout' && i.plan === plan)
      .sort((a, b) => a.sort - b.sort)
      .map((i) => i.name.trim())
      .filter(Boolean)
    return names.length ? names.map((n) => lineFrom(n, latestFor(setRows, n, plan))) : [blankLine(), blankLine(), blankLine()]
  })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const allExercises = useMemo(
    () => [...new Set([...items.filter((i) => i.grp === 'workout' && i.name.trim()).map((i) => i.name.trim()), ...setRows.map((r) => r.exercise)])].sort(),
    [items, setRows],
  )

  const isChanged = (l: Line) => snapshot(l.sets, l.remark) !== l.loaded
  const changedCount = lines.filter((l) => l.exercise.trim() && isChanged(l)).length

  // Only digits and one decimal mark go into the kg and reps boxes.
  const setCell = (key: string, i: number, field: keyof Cell, raw: string) => {
    const value = raw.replace(/[^0-9.,]/g, '')
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, sets: l.sets.map((c, j) => (j === i ? { ...c, [field]: value } : c)) } : l)))
  }
  const setLine = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  // Typing a known exercise name into an empty row fills in its latest numbers.
  const setExercise = (key: string, value: string) =>
    setLines((ls) =>
      ls.map((l) => {
        if (l.key !== key) return l
        const untouched = !isChanged(l) && l.since == null
        const r = untouched ? latestFor(setRows, value, plan) : undefined
        return r ? { ...lineFrom(value, r), key: l.key } : { ...l, exercise: value }
      }),
    )
  const move = (key: string, dir: -1 | 1) =>
    setLines((ls) => {
      const i = ls.findIndex((l) => l.key === key)
      const j = i + dir
      if (j < 0 || j >= ls.length) return ls
      const next = [...ls]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const save = async () => {
    const dayName = (plan ?? name).trim()
    if (!dayName) return setMsg('Give the day a name first, e.g. Leg day.')
    if (!plan && items.some((i) => i.grp === 'workout' && i.plan === dayName)) return setMsg(`“${dayName}” already exists. Pick another name.`)
    const named = lines.filter((l) => l.exercise.trim())
    if (!named.length) return setMsg('Add at least one exercise.')
    const day = today()
    setBusy(true)

    // 1. Keep the day's exercise list in step with the grid (order, added and removed rows).
    const existing = items.filter((i) => i.grp === 'workout' && i.plan === dayName)
    const nextSort = existing[0]?.plan_sort ?? Math.max(-1, ...items.filter((i) => i.grp === 'workout').map((i) => i.plan_sort ?? 0)) + 1
    const unused = [...existing]
    const list: Item[] = []
    for (const [idx, l] of named.entries()) {
      const n = l.exercise.trim()
      if (list.some((x) => lower(x.name) === lower(n))) continue
      const hit = unused.findIndex((e) => lower(e.name) === lower(n))
      const base = hit >= 0 ? unused.splice(hit, 1)[0] : { id: newId(), grp: 'workout' as const, plan: dayName, plan_sort: nextSort, target: '', note: '' }
      list.push({ ...base, plan: dayName, section: GRID_SECTION, sort: idx, name: n } as Item)
    }
    const before = new Map(existing.map((e) => [e.id, JSON.stringify(e)]))
    const changedItems = list.filter((i) => before.get(i.id) !== JSON.stringify(i))
    const removed = unused.map((u) => u.id)
    const planErr = await savePlans([...items.filter((i) => !(i.grp === 'workout' && i.plan === dayName)), ...list], changedItems, removed)

    // 2. Today's record: exercises changed now, plus those already saved today (so they are kept).
    const toRow = (l: Line, i: number) => ({
      sort: i,
      exercise: l.exercise.trim(),
      sets: l.sets.map((c) => ({ kg: toNum(c.kg), reps: toNum(c.reps) })).filter((c) => c.kg != null || c.reps != null),
      remark: l.remark.trim(),
    })
    const todays = named
      .map((l, i) => ({ l, row: toRow(l, i) }))
      .filter(({ l, row }) => (isChanged(l) || l.since === day) && (row.sets.length || row.remark))
    const hadToday = setRows.some((r) => r.logged_on === day && r.session === dayName)
    const logErr = todays.length || hadToday ? await saveSession(day, dayName, todays.map((t) => t.row)) : ''
    setBusy(false)

    const err = planErr || logErr
    if (err) return setMsg(`Not saved: ${err}`)
    const savedKeys = new Set(todays.map((t) => t.l.key))
    setLines((ls) => ls.map((l) => (savedKeys.has(l.key) ? { ...l, since: day, loaded: snapshot(l.sets, l.remark) } : l)))
    setMsg(todays.length ? `Saved. ${todays.length} exercise${todays.length > 1 ? 's' : ''} updated today.` : 'Saved the exercise list.')
    onSaved(dayName)
  }

  return (
    <section className="card sheet">
      <div className="sheet-head">
        {plan ? (
          <h2 className="card-title">{plan}</h2>
        ) : (
          <label className="field">
            <span>Name of the day</span>
            <input value={name} placeholder="e.g. Leg day" onChange={(e) => setName(e.target.value)} />
          </label>
        )}
      </div>
      <p className="muted small">Your current numbers. Change what you lift (more kg or reps), then Save. Each change is kept with its date for the Progress charts.</p>

      <div className="grid-scroll">
        <table className="set-grid">
          <thead>
            <tr>
              <th className="col-num">#</th>
              <th className="col-ex">Exercise</th>
              {Array.from({ length: SET_COUNT }, (_, i) => (
                <th key={i}>Set {i + 1}<span className="sub">kg × reps</span></th>
              ))}
              <th className="col-remark">Remark</th>
              <th aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, idx) => {
              const changed = l.exercise.trim() && isChanged(l)
              return (
                <tr key={l.key} className={changed ? 'row-changed' : ''}>
                  <td className="col-num muted">{idx + 1}</td>
                  <td className="col-ex">
                    <input list="all-exercises" value={l.exercise} placeholder="Exercise" onChange={(e) => setExercise(l.key, e.target.value)} />
                    <span className={`row-since${changed ? ' changed' : ''}`}>
                      {changed ? '● changed, not saved' : l.since ? (l.since === today() ? 'updated today' : `since ${formatDate(l.since)}`) : 'new'}
                    </span>
                  </td>
                  {l.sets.map((c, i) => (
                    <td key={i} className="col-set" data-set={`Set ${i + 1}`}>
                      <div className="cell-pair">
                        <input inputMode="decimal" aria-label={`${l.exercise || 'Row ' + (idx + 1)} set ${i + 1} kg`} placeholder="kg" value={c.kg} onChange={(e) => setCell(l.key, i, 'kg', e.target.value)} />
                        <span className="times">×</span>
                        <input inputMode="numeric" aria-label={`${l.exercise || 'Row ' + (idx + 1)} set ${i + 1} reps`} placeholder="reps" value={c.reps} onChange={(e) => setCell(l.key, i, 'reps', e.target.value)} />
                      </div>
                    </td>
                  ))}
                  <td className="col-remark">
                    <input value={l.remark} placeholder="Remark" onChange={(e) => setLine(l.key, { remark: e.target.value })} />
                  </td>
                  <td className="row-actions">
                    <button className="icon-btn" title="Move up" onClick={() => move(l.key, -1)}>↑</button>
                    <button className="icon-btn" title="Move down" onClick={() => move(l.key, 1)}>↓</button>
                    <button className="icon-btn danger" title="Remove row" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>🗑</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <datalist id="all-exercises">{allExercises.map((x) => <option key={x} value={x} />)}</datalist>
      </div>

      <div className="toolbar">
        <button className="btn small" onClick={() => setLines((ls) => [...ls, blankLine()])}>+ Add exercise</button>
        <button className="btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : changedCount ? `💾 Save (${changedCount} changed)` : '💾 Save'}</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>
    </section>
  )
}
