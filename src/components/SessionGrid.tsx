// A spreadsheet-style session log: one line per exercise, kg × reps for 5 sets, and a remark.
// Last time's numbers show in grey inside the empty boxes, so it is easy to beat them (progressive overload).
import { useMemo, useState } from 'react'
import { SET_COUNT, newId, today, usePlans, useSetLog, type SetRow } from '../lib/fitness'

type Cell = { kg: string; reps: string }
type Line = { key: string; exercise: string; sets: Cell[]; remark: string }

const emptySets = (): Cell[] => Array.from({ length: SET_COUNT }, () => ({ kg: '', reps: '' }))
const blankLine = (exercise = ''): Line => ({ key: newId(), exercise, sets: emptySets(), remark: '' })
const toNum = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))
const show = (n: number | null | undefined) => (n == null ? '' : String(n))

function formatDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function SessionGrid() {
  const { rows, state, error, saveSession } = useSetLog()
  const { items } = usePlans()
  const workoutPlans = useMemo(() => [...new Set(items.filter((i) => i.grp === 'workout').map((i) => i.plan))], [items])
  const allExercises = useMemo(
    () => [...new Set([...items.filter((i) => i.grp === 'workout' && i.name.trim()).map((i) => i.name.trim()), ...rows.map((r) => r.exercise)])].sort(),
    [items, rows],
  )

  const [date, setDate] = useState(today())
  const [session, setSession] = useState('')
  const [lines, setLines] = useState<Line[]>([blankLine()])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  // Fill the grid: a saved session for this date wins; otherwise the exercises of the plan with that name.
  const open = (d: string, s: string) => {
    setMsg('')
    const saved = rows.filter((r) => r.logged_on === d && r.session === s).sort((a, b) => a.sort - b.sort)
    if (saved.length) {
      setLines(
        saved.map((r) => ({
          key: r.id,
          exercise: r.exercise,
          sets: Array.from({ length: SET_COUNT }, (_, i) => ({ kg: show(r.sets?.[i]?.kg), reps: show(r.sets?.[i]?.reps) })),
          remark: r.remark,
        })),
      )
      setMsg('Opened the saved session. Change it and save again.')
      return
    }
    const planRows = items.filter((i) => i.grp === 'workout' && i.plan === s && i.name.trim())
    if (planRows.length) setLines(planRows.map((i) => blankLine(i.name.trim())))
  }

  // Last time this exercise was done before the chosen date (for the grey hints).
  const previous = (exercise: string): SetRow | undefined => {
    const key = exercise.trim().toLowerCase()
    if (!key) return undefined
    return rows
      .filter((r) => r.logged_on < date && r.exercise.trim().toLowerCase() === key)
      .sort((a, b) => b.logged_on.localeCompare(a.logged_on))[0]
  }

  const setCell = (key: string, i: number, field: keyof Cell, value: string) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, sets: l.sets.map((c, j) => (j === i ? { ...c, [field]: value } : c)) } : l)))
  const setLine = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const save = async () => {
    const name = session.trim() || 'Workout'
    const filled = lines
      .filter((l) => l.exercise.trim())
      .map((l, i) => ({
        sort: i,
        exercise: l.exercise.trim(),
        sets: l.sets.map((c) => ({ kg: toNum(c.kg), reps: toNum(c.reps) })).filter((c) => c.kg != null || c.reps != null),
        remark: l.remark.trim(),
      }))
    if (!filled.length) return setMsg('Add at least one exercise.')
    setBusy(true)
    const err = await saveSession(date, name, filled)
    setBusy(false)
    setSession(name)
    setMsg(err ? `Not saved: ${err}` : `Saved ${filled.length} exercises for ${formatDate(date)}.`)
  }

  const recent = useMemo(() => {
    const seen = new Map<string, { date: string; session: string; count: number }>()
    for (const r of rows) {
      const k = `${r.logged_on}|${r.session}`
      const e = seen.get(k) ?? { date: r.logged_on, session: r.session, count: 0 }
      e.count++
      seen.set(k, e)
    }
    return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
  }, [rows])

  return (
    <section className="card">
      <h2 className="card-title">📋 Workout session</h2>
      {state === 'error' && <p className="error small">{error}</p>}

      <div className="form-grid">
        <label className="field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => { setDate(e.target.value); open(e.target.value, session) }} />
        </label>
        <label className="field">
          <span>Session (e.g. Push day)</span>
          <input list="session-names" value={session} placeholder="Pick or type" onChange={(e) => { setSession(e.target.value); open(date, e.target.value) }} />
          <datalist id="session-names">{workoutPlans.map((p) => <option key={p} value={p} />)}</datalist>
        </label>
      </div>
      <p className="muted small">Picking a plan fills in its exercises. Grey numbers are last time’s; beat them by a rep or a little weight.</p>

      <div className="grid-scroll">
        <table className="set-grid">
          <thead>
            <tr>
              <th className="col-ex">Exercise</th>
              {Array.from({ length: SET_COUNT }, (_, i) => (
                <th key={i}>Set {i + 1}<span className="sub">kg × reps</span></th>
              ))}
              <th className="col-remark">Remark</th>
              <th aria-label="Delete" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const prev = previous(l.exercise)
              return (
                <tr key={l.key}>
                  <td className="col-ex">
                    <input list="all-exercises" value={l.exercise} placeholder="Exercise" onChange={(e) => setLine(l.key, { exercise: e.target.value })} />
                  </td>
                  {l.sets.map((c, i) => (
                    <td key={i}>
                      <div className="cell-pair">
                        <input inputMode="decimal" aria-label={`Set ${i + 1} kg`} placeholder={show(prev?.sets?.[i]?.kg) || 'kg'} value={c.kg} onChange={(e) => setCell(l.key, i, 'kg', e.target.value)} />
                        <span className="times">×</span>
                        <input inputMode="numeric" aria-label={`Set ${i + 1} reps`} placeholder={show(prev?.sets?.[i]?.reps) || 'reps'} value={c.reps} onChange={(e) => setCell(l.key, i, 'reps', e.target.value)} />
                      </div>
                    </td>
                  ))}
                  <td className="col-remark">
                    <input value={l.remark} placeholder={prev?.remark || 'Remark'} onChange={(e) => setLine(l.key, { remark: e.target.value })} />
                  </td>
                  <td>
                    <button className="icon-btn danger" title="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>🗑</button>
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
        <button className="btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : '💾 Save session'}</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>

      {recent.length > 0 && (
        <>
          <h3 className="small muted">Recent sessions (tap to open)</h3>
          <ul className="log-list">
            {recent.map((r) => (
              <li key={`${r.date}|${r.session}`}>
                <button className="link-row" onClick={() => { setDate(r.date); setSession(r.session); open(r.date, r.session) }}>
                  <span className="muted small">{formatDate(r.date)}</span>
                  <span className="grow">{r.session}</span>
                  <span className="muted small">{r.count} exercises</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
