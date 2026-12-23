// Module: job applications. Search, filter by status, open one for details, change its status and notes.
import { useMemo, useState } from 'react'
import { STATUSES, useJobs, type Job } from '../lib/jobs'

function statusClass(status: string) {
  if (status === 'Offer') return 'ok'
  if (status.startsWith('Interview')) return status.includes('rejected') ? 'bad' : 'ok'
  if (status === 'Rejected' || status === 'Withdrawn') return 'bad'
  return ''
}

function formatDate(d: string | null) {
  if (!d) return ''
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function JobDetails({ job, onUpdate }: { job: Job; onUpdate: (patch: { status?: string; my_note?: string }) => void }) {
  const [note, setNote] = useState(job.my_note)
  return (
    <div className="job-body">
      <label className="field">
        <span>Status</span>
        <select value={job.status} onChange={(e) => onUpdate({ status: e.target.value })}>
          {(STATUSES.includes(job.status) ? STATUSES : [job.status, ...STATUSES]).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {job.link && (
        <p><a href={job.link} target="_blank" rel="noreferrer">Open the posting ↗</a></p>
      )}
      {job.jd && <><h3>The job</h3><p>{job.jd}</p></>}
      {job.fit && <><h3>Why I fit</h3><p>{job.fit}</p></>}
      {job.gaps && <><h3>Gaps</h3><p>{job.gaps}</p></>}
      {job.interviews && <><h3>Interviews</h3><p>{job.interviews}</p></>}
      {job.radar_note && <><h3>Note when applying</h3><p>{job.radar_note}</p></>}
      {(job.contact || job.email || job.phone) && (
        <>
          <h3>Contact</h3>
          <p>
            {job.contact}
            {job.email && <> · <a href={`mailto:${job.email}`}>{job.email}</a></>}
            {job.phone && <> · <a href={`tel:${job.phone}`}>{job.phone}</a></>}
          </p>
        </>
      )}
      <h3>My notes</h3>
      <textarea
        className="notes"
        rows={3}
        placeholder="Replies, interview dates, follow-ups…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => note !== job.my_note && onUpdate({ my_note: note })}
      />
    </div>
  )
}

export function Jobs() {
  const { jobs, state, error, reload, update } = useJobs()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [open, setOpen] = useState<string | null>(null)

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const j of jobs) c[j.status] = (c[j.status] ?? 0) + 1
    return c
  }, [jobs])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return jobs.filter(
      (j) =>
        (filter === 'All' || j.status === filter) &&
        (!q || `${j.company} ${j.role} ${j.city}`.toLowerCase().includes(q)),
    )
  }, [jobs, query, filter])

  const chips = ['All', ...STATUSES.filter((s) => counts[s]), ...Object.keys(counts).filter((s) => !STATUSES.includes(s))]

  return (
    <div className="page">
      <header className="page-header">
        <h1>Jobs</h1>
        <span className="muted small">{jobs.length} applications</span>
      </header>

      {state === 'error' && (
        <p className="error">
          {error.includes('jobs') && error.includes('not') ? 'The jobs table is not set up in Supabase yet.' : error}{' '}
          <button className="btn small ghost" onClick={reload}>Try again</button>
        </p>
      )}
      {state === 'offline' && <p className="muted small">Offline: showing the copy saved on this device.</p>}
      {state === 'loading' && jobs.length === 0 && <p className="muted">Loading…</p>}
      {state === 'ready' && jobs.length === 0 && <p className="muted">No applications yet.</p>}

      {jobs.length > 0 && (
        <>
          <input
            className="search"
            type="search"
            placeholder="Search company, role or city"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="chips" role="group" aria-label="Filter by status">
            {chips.map((s) => (
              <button key={s} className={`chip${filter === s ? ' active' : ''}`} onClick={() => setFilter(s)}>
                {s} <span className="chip-count">{s === 'All' ? jobs.length : counts[s]}</span>
              </button>
            ))}
          </div>

          <ul className="card steps">
            {shown.map((job) => (
              <li key={job.id} className={`step${open === job.id ? ' open' : ''}`}>
                <button className="step-head job-head" onClick={() => setOpen(open === job.id ? null : job.id)} aria-expanded={open === job.id}>
                  <span className="grow">
                    <span className="job-company">{job.company}</span>
                    <span className="job-role">{job.role}</span>
                    <span className="muted small">
                      {formatDate(job.applied_on)}
                      {job.city && ` · ${job.city}`}
                      {job.match != null && ` · match ${job.match}%`}
                    </span>
                  </span>
                  <span className={`pill ${statusClass(job.status)}`}>{job.status}</span>
                </button>
                {open === job.id && <JobDetails job={job} onUpdate={(patch) => update(job.id, patch)} />}
              </li>
            ))}
            {shown.length === 0 && <li className="muted small job-empty">Nothing matches.</li>}
          </ul>
        </>
      )}
    </div>
  )
}
