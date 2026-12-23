// Progress: a rating per exercise (improving / steady / dropping) and line charts of one exercise over time.
import { useMemo, useState } from 'react'
import { exerciseHistory, rateExercise, useSetLog, type SessionStat } from '../lib/fitness'

function shortDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

const round = (n: number, step = 0.5) => Math.round(n / step) * step

// One series, one axis. Hover or tap a point to read its value.
function LineChart({ title, unit, points }: { title: string; unit: string; points: { date: string; value: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = 220
  const pad = { l: 44, r: 16, t: 16, b: 28 }
  const vals = points.map((p) => p.value)
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const span = hi - lo || Math.max(1, hi * 0.1)
  const min = Math.max(0, lo - span * 0.15)
  const max = hi + span * 0.15
  const x = (i: number) => (points.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + (i * (W - pad.l - pad.r)) / (points.length - 1))
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b)
  const ticks = [min, (min + max) / 2, max]
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const h = hover != null ? points[hover] : null

  return (
    <figure className="chart">
      <figcaption className="chart-title">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${points.map((p) => `${shortDate(p.date)} ${p.value} ${unit}`).join(', ')}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line className="chart-grid" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="chart-axis" x={pad.l - 6} y={y(t) + 4} textAnchor="end">{Math.round(t)}</text>
          </g>
        ))}
        {points.length > 1 && <path className="chart-line" d={path} />}
        {h && <line className="chart-cross" x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={H - pad.b} />}
        {points.map((p, i) => (
          <g key={p.date}>
            <circle className="chart-dot" cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4.5} />
            {/* bigger invisible target for mouse and finger */}
            <circle cx={x(i)} cy={y(p.value)} r={16} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          </g>
        ))}
        {points.length > 0 && (
          <>
            <text className="chart-axis" x={x(0)} y={H - 8} textAnchor={points.length === 1 ? 'middle' : 'start'}>{shortDate(points[0].date)}</text>
            {points.length > 1 && <text className="chart-axis" x={x(points.length - 1)} y={H - 8} textAnchor="end">{shortDate(points[points.length - 1].date)}</text>}
          </>
        )}
      </svg>
      <p className="chart-readout small">{h ? <><strong>{h.value} {unit}</strong> on {shortDate(h.date)}</> : <span className="muted">Hover or tap a point to see its value.</span>}</p>
    </figure>
  )
}

function topSet(s: SessionStat) {
  return s.topKg ? `${s.topKg} kg × ${s.topReps}` : `${s.reps} reps`
}

export function Progress() {
  const { rows, state, error } = useSetLog()

  const table = useMemo(() => {
    const names = [...new Set(rows.map((r) => r.exercise.trim()))]
    return names
      .map((name) => {
        const history = exerciseHistory(rows, name)
        return { name, history, rating: rateExercise(history), lastDate: history[history.length - 1]?.date ?? '' }
      })
      .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name))
  }, [rows])

  const [picked, setPicked] = useState('')
  const current = table.find((t) => t.name === picked) ?? table[0]

  if (state === 'error') return <p className="error">{error}</p>
  if (!table.length)
    return (
      <section className="card">
        <p>No sessions logged yet.</p>
        <p className="muted small">Log a session in the Log tab (kg × reps for each set). After two sessions of the same exercise, its trend and rating show here.</p>
      </section>
    )

  const counts = { ok: 0, flat: 0, warn: 0, new: 0 }
  for (const t of table) counts[t.rating.tone]++
  const weighted = current.history.some((h) => h.best > 0)

  return (
    <>
      <section className="card">
        <h2 className="card-title">How am I doing?</h2>
        <div className="stat-row">
          <span className="pill ok">📈 Improving {counts.ok}</span>
          <span className="pill">➖ Steady {counts.flat}</span>
          <span className="pill warnpill">📉 Dropping {counts.warn}</span>
          <span className="pill bad">🆕 New {counts.new}</span>
        </div>
        <p className="muted small">Each exercise compares your latest session with the average of the 3 before it (estimated max from kg × reps).</p>
        <div className="grid-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Exercise</th><th>Last</th><th>Top set</th><th>Change</th><th>Rating</th></tr>
            </thead>
            <tbody>
              {table.map((t) => {
                const last = t.history[t.history.length - 1]
                return (
                  <tr key={t.name} className={t.name === current.name ? 'selected' : ''} onClick={() => setPicked(t.name)}>
                    <td><button className="link-btn">{t.name}</button></td>
                    <td className="muted">{shortDate(t.lastDate)}</td>
                    <td>{topSet(last)}</td>
                    <td>{t.rating.change == null ? '–' : `${t.rating.change > 0 ? '+' : ''}${t.rating.change.toFixed(1)} %`}</td>
                    <td><span className={`pill ${t.rating.tone === 'ok' ? 'ok' : t.rating.tone === 'warn' ? 'warnpill' : t.rating.tone === 'new' ? 'bad' : ''}`}>{t.rating.label}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">{current.name}</h2>
        <p className={`small rating-text ${current.rating.tone}`}><strong>{current.rating.label}.</strong> {current.rating.text}</p>
        {weighted ? (
          <>
            <LineChart title="Estimated max (kg)" unit="kg" points={current.history.map((h) => ({ date: h.date, value: round(h.best) }))} />
            <LineChart title="Volume per session (kg × reps)" unit="kg" points={current.history.map((h) => ({ date: h.date, value: Math.round(h.volume) }))} />
          </>
        ) : (
          <LineChart title="Total reps per session" unit="reps" points={current.history.map((h) => ({ date: h.date, value: h.reps }))} />
        )}
        <div className="grid-scroll">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Top set</th><th>Est. max</th><th>Volume</th><th>Reps</th></tr></thead>
            <tbody>
              {[...current.history].reverse().map((h) => (
                <tr key={h.date}>
                  <td>{shortDate(h.date)}</td>
                  <td>{topSet(h)}</td>
                  <td>{h.best ? `${round(h.best)} kg` : '–'}</td>
                  <td>{h.volume ? `${Math.round(h.volume)} kg` : '–'}</td>
                  <td>{h.reps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
