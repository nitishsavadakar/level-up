// A gym day as a spreadsheet: one line per exercise, kg × reps for 5 sets, and a remark. Always editable.
// "Save" stores the numbers for the chosen date AND keeps the day's exercise list in step with the grid.
// Last time's numbers show in grey inside the empty boxes, so it is easy to beat them (progressive overload).
import { useMemo, useState } from 'react'
import { SET_COUNT, newId, today, type Item, type SetRow } from '../lib/fitness'

type Cell = { kg: string; reps: string }
type Line = { key: string; exercise: string; sets: Cell[]; remark: string }

export const GRID_SECTION = 'Exercises'

const emptySets = (): Cell[] => Array.from({ length: SET_COUNT }, () => ({ kg: '', reps: '' }))
const blankLine = (exercise = ''): Line => ({ key: newId(), exercise, sets: emptySets(), remark: '' })
const toNum = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))
const show = (n: number | null | undefined) => (n == null ? '' : String(n))

function formatDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

// A plan is shown as a grid when it is a plain list of exercises (like "Push day").
export function isGridPlan(items: Item[]) {
  return items.length > 0 && items.every((i) => i.section === GRID_SECTION)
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
  const planItems = useMemo(() => items.filter((i) => i.grp === 'workout' && i.plan === plan).sort((a, b) => a.sort - b.sort), [items, plan])

  const build = (d: string): Line[] => {
    // Every exercise of the day in plan order: with the numbers saved for this date, or empty.
    const saved = setRows.filter((r) => r.logged_on === d && r.session === plan).sort((a, b) => a.sort - b.sort)
    const fromSaved = (r: SetRow): Line => ({
      key: r.id,
      exercise: r.exercise,
      sets: Array.from({ length: SET_COUNT }, (_, i) => ({ kg: show(r.sets?.[i]?.kg), reps: show(r.sets?.[i]?.reps) })),
      remark: r.remark,
    })
    const names = planItems.map((i) => i.name.trim()).filter(Boolean)
    const lower = (x: string) => x.trim().toLowerCase()
    const rows = names.map((n) => {
      const hit = saved.find((r) => lower(r.exercise) === lower(n))
      return hit ? fromSaved(hit) : blankLine(n)
    })
    const extra = saved.filter((r) => !names.some((n) => lower(n) === lower(r.exercise))).map(fromSaved)
    const all = [...rows, ...extra]
    return all.length ? all : [blankLine(), blankLine(), blankLine()]
  }

  const [date, setDate] = useState(today())
  const [name, setName] = useState(plan ?? '')
  const [lines, setLines] = useState<Line[]>(() => build(today()))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const savedOnDate = (d: string) => setRows.some((r) => r.logged_on === d && r.session === plan)

  const allExercises = useMemo(
    () => [...new Set([...items.filter((i) => i.grp === 'workout' && i.name.trim()).map((i) => i.name.trim()), ...setRows.map((r) => r.exercise)])].sort(),
    [items, setRows],
  )

  // Last time this exercise was done before the chosen date (for the grey hints).
  const previous = (exercise: string): SetRow | undefined => {
    const key = exercise.trim().toLowerCase()
    if (!key) return undefined
    return setRows
      .filter((r) => r.logged_on < date && r.exercise.trim().toLowerCase() === key)
      .sort((a, b) => b.logged_on.localeCompare(a.logged_on))[0]
  }

  const setCell = (key: string, i: number, field: keyof Cell, value: string) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, sets: l.sets.map((c, j) => (j === i ? { ...c, [field]: value } : c)) } : l)))
  const setLine = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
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
    setBusy(true)

    // 1. Keep the day's exercise list in step with the grid (order, added and removed rows).
    const existing = items.filter((i) => i.grp === 'workout' && i.plan === dayName)
    const nextSort = existing[0]?.plan_sort ?? Math.max(-1, ...items.filter((i) => i.grp === 'workout').map((i) => i.plan_sort ?? 0)) + 1
    const unused = [...existing]
    const list: Item[] = []
    for (const [idx, l] of named.entries()) {
      const n = l.exercise.trim()
      if (list.some((x) => x.name.toLowerCase() === n.toLowerCase())) continue
      const hit = unused.findIndex((e) => e.name.trim().toLowerCase() === n.toLowerCase())
      const base = hit >= 0 ? unused.splice(hit, 1)[0] : { id: newId(), grp: 'workout' as const, plan: dayName, plan_sort: nextSort, target: '', note: '' }
      list.push({ ...base, plan: dayName, section: GRID_SECTION, sort: idx, name: n } as Item)
    }
    const before = new Map(existing.map((e) => [e.id, JSON.stringify(e)]))
    const changed = list.filter((i) => before.get(i.id) !== JSON.stringify(i))
    const removed = unused.map((u) => u.id)
    const planErr = await savePlans([...items.filter((i) => !(i.grp === 'workout' && i.plan === dayName)), ...list], changed, removed)

    // 2. Store the numbers for this date (rows without any kg, reps or remark are only kept in the list).
    const filled = named
      .map((l, i) => ({
        sort: i,
        exercise: l.exercise.trim(),
        sets: l.sets.map((c) => ({ kg: toNum(c.kg), reps: toNum(c.reps) })).filter((c) => c.kg != null || c.reps != null),
        remark: l.remark.trim(),
      }))
      .filter((r) => r.sets.length || r.remark)
    const logErr = filled.length || savedOnDate(date) ? await saveSession(date, dayName, filled) : ''
    setBusy(false)

    const err = planErr || logErr
    if (err) return setMsg(`Not saved: ${err}`)
    setMsg(filled.length ? `Saved ${filled.length} exercises for ${formatDate(date)}.` : 'Saved the exercise list.')
    onSaved(dayName)
  }

  const history = useMemo(() => {
    const dates = [...new Set(setRows.filter((r) => r.session === plan).map((r) => r.logged_on))]
    return dates.sort((a, b) => b.localeCompare(a)).slice(0, 8)
  }, [setRows, plan])

  const openDate = (d: string) => {
    setDate(d)
    setLines(build(d))
    setMsg(savedOnDate(d) ? `Opened ${formatDate(d)}.` : '')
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
        <label className="field date-field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => openDate(e.target.value)} />
        </label>
      </div>
      <p className="muted small">Type straight into the boxes. Grey numbers are last time’s: beat them by a rep or a little weight.</p>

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
              const prev = previous(l.exercise)
              return (
                <tr key={l.key}>
                  <td className="col-num muted">{idx + 1}</td>
                  <td className="col-ex">
                    <input list="all-exercises" value={l.exercise} placeholder="Exercise" onChange={(e) => setLine(l.key, { exercise: e.target.value })} />
                  </td>
                  {l.sets.map((c, i) => (
                    <td key={i}>
                      <div className="cell-pair">
                        <input inputMode="decimal" aria-label={`${l.exercise || 'Row ' + (idx + 1)} set ${i + 1} kg`} placeholder={show(prev?.sets?.[i]?.kg) || 'kg'} value={c.kg} onChange={(e) => setCell(l.key, i, 'kg', e.target.value)} />
                        <span className="times">×</span>
                        <input inputMode="numeric" aria-label={`${l.exercise || 'Row ' + (idx + 1)} set ${i + 1} reps`} placeholder={show(prev?.sets?.[i]?.reps) || 'reps'} value={c.reps} onChange={(e) => setCell(l.key, i, 'reps', e.target.value)} />
                      </div>
                    </td>
                  ))}
                  <td className="col-remark">
                    <input value={l.remark} placeholder={prev?.remark || 'Remark'} onChange={(e) => setLine(l.key, { remark: e.target.value })} />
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
        <button className="btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : '💾 Save'}</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>

      {history.length > 0 && (
        <p className="small history-line">
          <span className="muted">Earlier: </span>
          {history.map((d) => (
            <button key={d} className={`chip small-chip${d === date ? ' active' : ''}`} onClick={() => openDate(d)}>{formatDate(d)}</button>
          ))}
        </p>
      )}
    </section>
  )
}
