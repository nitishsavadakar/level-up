// Module: Fitness. Workout plans, nutrition plans (both editable) and a log of lifts, runs and body weight.
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { exerciseHistory, newId, today, useLog, usePlans, useSetLog, type Group, type Item, type Lift, type Weigh } from '../lib/fitness'
import { DayGrid, isGridPlan } from '../components/SessionGrid'
import { Progress } from '../components/Progress'

const LABELS: Record<Group, { name: string; target: string; note: string; newPlan: string }> = {
  workout: { name: 'Exercise', target: 'Sets × reps', note: 'Why / tip', newPlan: 'New workout plan' },
  nutrition: { name: 'Meal / food', target: 'Amount', note: 'What / why', newPlan: 'New nutrition plan' },
}

function formatDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// Sections in the order they first appear.
function sectionsOf(items: Item[]) {
  const order: string[] = []
  for (const i of items) if (!order.includes(i.section)) order.push(i.section)
  return order.map((s) => ({ section: s, items: items.filter((i) => i.section === s) }))
}

function lastLift(lifts: Lift[], exercise: string): string {
  const key = exercise.trim().toLowerCase()
  const hit = lifts.find((l) => l.exercise.trim().toLowerCase() === key)
  if (!hit) return ''
  const parts = [
    hit.weight_kg != null && `${hit.weight_kg} kg`,
    hit.reps != null && `${hit.sets ?? 1}×${hit.reps}`,
    hit.distance_km != null && `${hit.distance_km} km`,
    hit.minutes != null && `${hit.minutes} min`,
  ].filter(Boolean)
  return `Last: ${parts.join(' · ')} (${formatDate(hit.logged_on)})`
}

// Last session's heaviest set from the set log, e.g. "Last: 50 kg × 8 (23 Dec)".
function lastSet(rows: ReturnType<typeof useSetLog>['rows'], exercise: string): string {
  const h = exerciseHistory(rows, exercise)
  const s = h[h.length - 1]
  if (!s) return ''
  return `Last: ${s.topKg ? `${s.topKg} kg × ${s.topReps}` : `${s.reps} reps`} (${formatDate(s.date)})`
}

// ── Plans (workouts or nutrition) ───────────────────────────────────────────
function PlanTab({ grp }: { grp: Group }) {
  const { items, state, error, reload, save, saveOrder } = usePlans()
  const lifts = useLog<Lift>('workout_log').rows
  const setLog = useSetLog()
  const setRows = setLog.rows
  const mine = useMemo(() => items.filter((i) => i.grp === grp), [items, grp])
  // Plans in the saved order (then by name).
  const plans = useMemo(() => {
    const pos = new Map<string, number>()
    for (const i of mine) pos.set(i.plan, Math.min(pos.get(i.plan) ?? Infinity, i.plan_sort ?? 100))
    return [...pos.keys()].sort((a, b) => pos.get(a)! - pos.get(b)! || a.localeCompare(b))
  }, [mine])
  const [arranging, setArranging] = useState<string[] | null>(null) // not null = the Arrange list is open
  const nextPlanSort = Math.max(-1, ...mine.map((i) => i.plan_sort ?? 0)) + 1
  const moveInOrder = (i: number, dir: -1 | 1) =>
    setArranging((list) => {
      const next = [...list!]
      const j = i + dir
      if (j < 0 || j >= next.length) return next
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const saveArrange = async () => {
    setBusy(true)
    const err = await saveOrder(grp, arranging!)
    setBusy(false)
    if (err) return setMsg(`Not saved: ${err}`)
    setArranging(null)
    setMsg('Order saved.')
  }
  const [picked, setPicked] = useState('')
  const plan = plans.includes(picked) ? picked : (plans[0] ?? '')
  const [newDay, setNewDay] = useState(false) // true = a new gym day grid is open

  const [draft, setDraft] = useState<Item[] | null>(null) // not null = editing
  const [editing, setEditing] = useState('') // the plan being edited ('' = a new plan)
  const [planName, setPlanName] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const L = LABELS[grp]

  const startEdit = (name = plan, rows = mine.filter((i) => i.plan === plan), original = plan) => {
    setEditing(original)
    setDraft(rows.map((r) => ({ ...r })))
    setPlanName(name)
    setMsg('')
    setConfirmDelete(false)
  }

  const newPlan = () => {
    let name = L.newPlan
    for (let n = 2; plans.includes(name); n++) name = `${L.newPlan} ${n}`
    startEdit(name, [{ id: newId(), grp, plan: name, plan_sort: nextPlanSort, section: 'Section 1', sort: 0, name: '', target: '', note: '' }], '')
  }

  const edit = (id: string, patch: Partial<Item>) => setDraft((d) => d!.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const renameSection = (from: string, to: string) => setDraft((d) => d!.map((i) => (i.section === from ? { ...i, section: to } : i)))
  const addRow = (section: string) => {
    setDraft((d) => {
      const list = [...d!]
      const lastIdx = list.map((i) => i.section).lastIndexOf(section)
      list.splice(lastIdx + 1, 0, { id: newId(), grp, plan: editing, plan_sort: list[0]?.plan_sort ?? nextPlanSort, section, sort: 0, name: '', target: '', note: '' })
      return list
    })
  }
  const addSection = () =>
    setDraft((d) => [...d!, { id: newId(), grp, plan: editing, plan_sort: d![0]?.plan_sort ?? nextPlanSort, section: `New section ${sectionsOf(d!).length + 1}`, sort: 0, name: '', target: '', note: '' }])
  const removeRow = (id: string) => setDraft((d) => d!.filter((i) => i.id !== id))
  const move = (id: string, dir: -1 | 1) =>
    setDraft((d) => {
      const list = [...d!]
      const i = list.findIndex((x) => x.id === id)
      const j = i + dir
      if (j < 0 || j >= list.length || list[j].section !== list[i].section) return list
      ;[list[i], list[j]] = [list[j], list[i]]
      return list
    })

  const commit = async (deletePlan = false) => {
    if (!draft) return
    const name = planName.trim() || editing || L.newPlan
    if (name !== editing && plans.includes(name)) return setMsg(`A plan called “${name}” already exists. Pick another name.`)
    const original = editing ? mine.filter((i) => i.plan === editing) : []
    const final = deletePlan
      ? []
      : draft
          .filter((i) => i.name.trim() || i.target.trim() || i.note.trim())
          .map((i, idx) => ({ ...i, plan: name, section: i.section.trim(), sort: idx }))
    const before = new Map(original.map((i) => [i.id, JSON.stringify(i)]))
    const changed = final.filter((i) => before.get(i.id) !== JSON.stringify(i))
    const removed = original.filter((o) => !final.some((f) => f.id === o.id)).map((o) => o.id)
    setBusy(true)
    const err = await save([...items.filter((i) => !(i.grp === grp && i.plan === editing)), ...final], changed, removed)
    setBusy(false)
    if (err) return setMsg(`Not saved: ${err}`)
    setDraft(null)
    setPicked(deletePlan ? '' : name)
    setMsg(deletePlan ? 'Plan deleted.' : 'Saved.')
  }

  const shown = draft ?? mine.filter((i) => i.plan === plan)
  const grid = grp === 'workout' && !draft && (newDay || isGridPlan(mine.filter((i) => i.plan === plan)))
  const gridReady = state !== 'loading' && setLog.state !== 'loading'

  return (
    <>
      {state === 'error' && (
        <p className="error">
          {error} <button className="btn small ghost" onClick={reload}>Try again</button>
        </p>
      )}
      {state === 'offline' && <p className="muted small">Offline: showing the copy saved on this device.</p>}

      <div className="chips" role="group" aria-label="Plans">
        {plans.map((p) => (
          <button key={p} className={`chip${p === plan && !draft && !newDay ? ' active' : ''}`} disabled={!!draft} onClick={() => { setPicked(p); setNewDay(false); setMsg('') }}>
            {p}
          </button>
        ))}
        {!draft && grp === 'workout' && <button className={`chip${newDay ? ' active' : ''}`} onClick={() => { setNewDay(true); setMsg('') }}>+ New gym day</button>}
        {!draft && <button className="chip" onClick={() => { setNewDay(false); newPlan() }}>+ New plan</button>}
        {!draft && !arranging && plans.length > 1 && <button className="chip" onClick={() => { setArranging(plans); setMsg('') }}>↕ Arrange</button>}
      </div>

      {arranging && (
        <section className="card edit-bar">
          <h2 className="card-title">Arrange plans</h2>
          <p className="muted small">Move them into the order you want, then save.</p>
          <ol className="arrange-list">
            {arranging.map((p, i) => (
              <li key={p}>
                <span className="muted">{i + 1}.</span>
                <span className="grow">{p}</span>
                <button className="icon-btn" title="Move up" disabled={i === 0} onClick={() => moveInOrder(i, -1)}>↑</button>
                <button className="icon-btn" title="Move down" disabled={i === arranging.length - 1} onClick={() => moveInOrder(i, 1)}>↓</button>
              </li>
            ))}
          </ol>
          <div className="toolbar">
            <button className="btn small primary" disabled={busy} onClick={saveArrange}>{busy ? 'Saving…' : '💾 Save order'}</button>
            <button className="btn small ghost" disabled={busy} onClick={() => setArranging(null)}>Cancel</button>
          </div>
        </section>
      )}

      {!draft && plan && !newDay && (
        <div className="toolbar">
          <button className="btn small" onClick={() => startEdit()}>{grid ? '✏️ Rename or delete this day' : '✏️ Edit'}</button>
          {msg && <span className="muted small">{msg}</span>}
        </div>
      )}
      {state === 'ready' && !plan && !draft && <p className="muted">No plans yet. Tap “+ New plan”.</p>}

      {draft && (
        <div className="card edit-bar">
          <label className="field">
            <span>Plan name</span>
            <input value={planName} onChange={(e) => setPlanName(e.target.value)} />
          </label>
          <div className="toolbar">
            <button className="btn small primary" disabled={busy} onClick={() => commit()}>{busy ? 'Saving…' : '💾 Save changes'}</button>
            <button className="btn small ghost" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
            {!confirmDelete ? (
              <button className="btn small ghost danger" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete plan</button>
            ) : (
              <button className="btn small danger-fill" disabled={busy} onClick={() => commit(true)}>Yes, delete “{editing || planName}”</button>
            )}
          </div>
          {msg && <p className="error small">{msg}</p>}
          <p className="muted small">Empty rows are dropped when you save.</p>
        </div>
      )}

      {grid && gridReady && (
        <DayGrid
          key={newDay ? 'new-day' : plan}
          plan={newDay ? null : plan}
          items={items}
          savePlans={save}
          setRows={setRows}
          saveSession={setLog.saveSession}
          onSaved={(name) => { setNewDay(false); setPicked(name) }}
        />
      )}
      {grid && !gridReady && <p className="muted">Loading…</p>}

      {!grid && sectionsOf(shown).map(({ section, items: rows }) => (
        <section key={rows[0].id} className="card">
          {draft ? (
            <input className="section-input" value={section} placeholder="Section name" onChange={(e) => renameSection(section, e.target.value)} />
          ) : (
            section && <h2 className="card-title">{section}</h2>
          )}

          {!draft && (
            <ul className="plan-list">
              {rows.map((i) => {
                const last = grp === 'workout' ? lastSet(setRows, i.name) || lastLift(lifts, i.name) : ''
                return (
                  <li key={i.id}>
                    <div className="plan-row">
                      <span className="plan-name">{i.name}</span>
                      {i.target && <span className="plan-target">{i.target}</span>}
                    </div>
                    {i.note && <p className="muted small plan-note">{i.note}</p>}
                    {last && <p className="small plan-last">{last}</p>}
                  </li>
                )
              })}
            </ul>
          )}

          {draft && (
            <>
              {rows.map((i) => (
                <div key={i.id} className="edit-row">
                  <input aria-label={L.name} placeholder={L.name} value={i.name} onChange={(e) => edit(i.id, { name: e.target.value })} />
                  <input aria-label={L.target} placeholder={L.target} value={i.target} onChange={(e) => edit(i.id, { target: e.target.value })} />
                  <textarea aria-label={L.note} placeholder={L.note} rows={2} value={i.note} onChange={(e) => edit(i.id, { note: e.target.value })} />
                  <div className="edit-actions">
                    <button className="icon-btn" title="Move up" onClick={() => move(i.id, -1)}>↑</button>
                    <button className="icon-btn" title="Move down" onClick={() => move(i.id, 1)}>↓</button>
                    <button className="icon-btn danger" title="Delete row" onClick={() => removeRow(i.id)}>🗑</button>
                  </div>
                </div>
              ))}
              <button className="btn small ghost" onClick={() => addRow(section)}>+ Add row</button>
            </>
          )}
        </section>
      ))}

      {draft && (
        <div className="toolbar">
          <button className="btn small" onClick={addSection}>+ Add section</button>
          <button className="btn small primary" disabled={busy} onClick={() => commit()}>{busy ? 'Saving…' : '💾 Save changes'}</button>
        </div>
      )}
    </>
  )
}

// ── Log ─────────────────────────────────────────────────────────────────────
const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))

function LogTab() {
  const body = useLog<Weigh>('body_log')
  const lifts = useLog<Lift>('workout_log')
  const planItems = usePlans().items
  const exercises = useMemo(
    () =>
      [...new Set([...planItems.filter((i) => i.grp === 'workout' && i.name.trim()).map((i) => i.name.trim()), ...lifts.rows.map((x) => x.exercise)])].sort(),
    [planItems, lifts.rows],
  )

  const [w, setW] = useState({ date: today(), kg: '', note: '' })
  const [l, setL] = useState({ date: today(), exercise: '', sets: '', reps: '', kg: '', km: '', min: '', note: '' })
  const [msg, setMsg] = useState({ body: '', lift: '' })

  const addWeight = async () => {
    if (!num(w.kg)) return setMsg({ ...msg, body: 'Enter your weight in kg.' })
    const err = await body.add({ logged_on: w.date, weight_kg: num(w.kg)!, note: w.note })
    setMsg({ ...msg, body: err ? `Not saved: ${err}` : 'Saved.' })
    if (!err) setW({ ...w, kg: '', note: '' })
  }

  const addLift = async () => {
    if (!l.exercise.trim()) return setMsg({ ...msg, lift: 'Enter the exercise.' })
    const err = await lifts.add({
      logged_on: l.date,
      exercise: l.exercise.trim(),
      sets: num(l.sets),
      reps: num(l.reps),
      weight_kg: num(l.kg),
      distance_km: num(l.km),
      minutes: num(l.min),
      note: l.note,
    })
    setMsg({ ...msg, lift: err ? `Not saved: ${err}` : 'Saved.' })
    if (!err) setL({ ...l, sets: '', reps: '', kg: '', km: '', min: '', note: '' })
  }

  // Average of the last 7 days that have a weight, as the plan suggests.
  const avg7 = useMemo(() => {
    const cutoff = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)
    const recent = body.rows.filter((r) => r.logged_on > cutoff)
    if (!recent.length) return null
    return (recent.reduce((s, r) => s + Number(r.weight_kg), 0) / recent.length).toFixed(1)
  }, [body.rows])

  return (
    <>
      {(body.state === 'error' || lifts.state === 'error') && <p className="error">{body.error || lifts.error}</p>}

      <section className="card">
        <h2 className="card-title">⚖️ Body weight</h2>
        {avg7 && <p className="big">7-day average: {avg7} kg</p>}
        <div className="form-grid">
          <label className="field"><span>Date</span><input type="date" value={w.date} onChange={(e) => setW({ ...w, date: e.target.value })} /></label>
          <label className="field"><span>Weight (kg)</span><input inputMode="decimal" placeholder="kg" value={w.kg} onChange={(e) => setW({ ...w, kg: e.target.value })} /></label>
          <label className="field wide"><span>Note</span><input placeholder="optional" value={w.note} onChange={(e) => setW({ ...w, note: e.target.value })} /></label>
        </div>
        <div className="toolbar">
          <button className="btn small primary" onClick={addWeight}>💾 Save weight</button>
          {msg.body && <span className="muted small">{msg.body}</span>}
        </div>
        <ul className="log-list">
          {body.rows.slice(0, 10).map((r) => (
            <li key={r.id}>
              <span className="muted small">{formatDate(r.logged_on)}</span>
              <span className="grow">{Number(r.weight_kg)} kg {r.note && <span className="muted small">· {r.note}</span>}</span>
              <button className="icon-btn danger" title="Delete" onClick={() => body.remove(r.id)}>🗑</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="card-title">🏃 Runs, rides and other</h2>
        <div className="form-grid">
          <label className="field"><span>Date</span><input type="date" value={l.date} onChange={(e) => setL({ ...l, date: e.target.value })} /></label>
          <label className="field wide">
            <span>Exercise</span>
            <input list="exercise-names" placeholder="e.g. Squat" value={l.exercise} onChange={(e) => setL({ ...l, exercise: e.target.value })} />
            <datalist id="exercise-names">{exercises.map((x) => <option key={x} value={x} />)}</datalist>
          </label>
          <label className="field"><span>Sets</span><input inputMode="numeric" value={l.sets} onChange={(e) => setL({ ...l, sets: e.target.value })} /></label>
          <label className="field"><span>Reps</span><input inputMode="numeric" value={l.reps} onChange={(e) => setL({ ...l, reps: e.target.value })} /></label>
          <label className="field"><span>Weight (kg)</span><input inputMode="decimal" value={l.kg} onChange={(e) => setL({ ...l, kg: e.target.value })} /></label>
          <label className="field"><span>Distance (km)</span><input inputMode="decimal" value={l.km} onChange={(e) => setL({ ...l, km: e.target.value })} /></label>
          <label className="field"><span>Time (min)</span><input inputMode="decimal" value={l.min} onChange={(e) => setL({ ...l, min: e.target.value })} /></label>
          <label className="field wide"><span>Note</span><input placeholder="optional, e.g. felt easy" value={l.note} onChange={(e) => setL({ ...l, note: e.target.value })} /></label>
        </div>
        <div className="toolbar">
          <button className="btn small primary" onClick={addLift}>💾 Save entry</button>
          {msg.lift && <span className="muted small">{msg.lift}</span>}
        </div>
        <ul className="log-list">
          {lifts.rows.slice(0, 40).map((r) => (
            <li key={r.id}>
              <span className="muted small">{formatDate(r.logged_on)}</span>
              <span className="grow">
                <strong>{r.exercise}</strong>{' '}
                {[
                  r.sets != null && r.reps != null ? `${r.sets}×${r.reps}` : r.reps != null ? `${r.reps} reps` : '',
                  r.weight_kg != null ? `${Number(r.weight_kg)} kg` : '',
                  r.distance_km != null ? `${Number(r.distance_km)} km` : '',
                  r.minutes != null ? `${Number(r.minutes)} min` : '',
                ].filter(Boolean).join(' · ')}
                {r.note && <span className="muted small"> · {r.note}</span>}
              </span>
              <button className="icon-btn danger" title="Delete" onClick={() => lifts.remove(r.id)}>🗑</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────
export function Fitness() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'workouts'
  const tabs = [
    { id: 'workouts', label: 'Workouts' },
    { id: 'nutrition', label: 'Nutrition' },
    { id: 'log', label: 'Log' },
    { id: 'progress', label: 'Progress' },
  ]
  return (
    <div className="page">
      <header className="page-header">
        <h1>Fitness</h1>
        <div className="tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setParams(t.id === 'workouts' ? {} : { tab: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
      </header>
      {tab === 'workouts' && <PlanTab key="w" grp="workout" />}
      {tab === 'nutrition' && <PlanTab key="n" grp="nutrition" />}
      {tab === 'log' && <LogTab />}
      {tab === 'progress' && <Progress />}
    </div>
  )
}
