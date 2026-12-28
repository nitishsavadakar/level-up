// One project as a checklist: tap a step to open it (instructions, expected result, notes, Done).
// A project with a workflow map (QuoteDesk) shows it on top; ticking a step fills the map at once.
// ✏️ Edit step changes the step's title and text; it is saved to my database.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import type { Project, Step } from '../lib/content'
import { useData, percentDone } from '../lib/data'
import { useLibrary } from '../lib/library'
import { Markdown } from '../components/Markdown'
import { NotesBox } from '../components/NotesBox'
import { ProgressBar } from '../components/ProgressBar'
import { SyncBadge } from '../components/SyncBadge'
import QuoteDeskMap from './QuoteDeskMap'
import { StepLearning, learnFirstTopics } from '../components/StepLearning'

function StepEditor({ project, step, onClose }: { project: Project; step: Step; onClose: () => void }) {
  const { saveProject } = useLibrary()
  const [title, setTitle] = useState(step.title)
  const [body, setBody] = useState(step.body)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!title.trim()) return setMsg('The title cannot be empty.')
    setBusy(true)
    const steps = project.steps.map((s) => (s.id === step.id ? { ...s, title: title.trim(), body } : s))
    const err = await saveProject({ ...project, steps })
    setBusy(false)
    if (err) return setMsg(`Not saved: ${err}`)
    onClose()
  }
  return (
    <div className="editor">
      <label className="field"><span>Step title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Text (**bold**, - list)</span><textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <div className="toolbar">
        <button className="btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : '💾 Save'}</button>
        <button className="btn small" onClick={onClose}>Cancel</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>
    </div>
  )
}

export function ProjectPage() {
  const { slug = '' } = useParams()
  const { hash } = useLocation()
  const { findProject, mapFor, ready, tracks } = useLibrary()
  const project = findProject(slug)
  const map = mapFor(slug)
  const { progress, setDone } = useData()
  const firstOpen = project?.steps.find((s) => !progress[s.id])?.id
  const [open, setOpen] = useState<string | undefined>(decodeURIComponent(hash.slice(1)) || firstOpen)
  const [editing, setEditing] = useState<string | undefined>()

  const initialOpen = useRef(open)
  useEffect(() => {
    // scroll to the open step once, when the page opens
    if (initialOpen.current) document.getElementById(initialOpen.current)?.scrollIntoView({ block: 'start' })
  }, [])

  // A step link on the map (#step:…) opens that step and scrolls to it.
  useEffect(() => {
    const onHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1))
      if (!id.startsWith('step:')) return
      setOpen(id)
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (!project) return <div className="page"><p>{ready ? 'Project not found.' : 'Loading…'} <Link to="/learn?tab=projects">Back</Link></p></div>

  const ids = project.steps.map((s) => s.id)
  const stepId = (short: string) => `step:${project.slug}:${short}`

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/learn?tab=projects" className="back">← Projects</Link>
          <h1>{project.title}</h1>
          <SyncBadge />
        </div>
      </header>

      {map && <QuoteDeskMap nodes={map} isDone={(id) => Boolean(progress[stepId(id)])} stepHref={(id) => `#${stepId(id)}`} />}

      <section className="card">
        <ProgressBar percent={percentDone(ids, progress)} label={`${ids.filter((id) => progress[id]).length}/${ids.length} steps`} />
        {project.intro && <Markdown text={project.intro} />}
      </section>

      <ol className="steps">
        {project.steps.map((step, i) => {
          const done = Boolean(progress[step.id])
          const isOpen = open === step.id
          return (
            <li key={step.id} id={step.id} className={`card step${isOpen ? ' open' : ''}`}>
              <button className="step-head" onClick={() => setOpen(isOpen ? undefined : step.id)} aria-expanded={isOpen}>
                <span className="status">{done ? '✅' : step.id === firstOpen ? '●' : '○'}</span>
                <span className="grow">{/^\d+\.\d+\s/.test(step.title) ? step.title : `${i + 1}. ${step.title}`}</span>
                <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              </button>
              {isOpen && (
                <div className="step-body">
                  {editing === step.id ? (
                    <StepEditor project={project} step={step} onClose={() => setEditing(undefined)} />
                  ) : (
                    <>
                      <StepLearning
                        topics={learnFirstTopics(step.body, tracks)}
                        node={map?.find((n) => n.steps.some((s) => stepId(s.id) === step.id))}
                        progress={progress}
                      />
                      <h3 className="do-title">🛠 What you do</h3>
                      <Markdown text={step.body} />
                      <button className="btn ghost small" onClick={() => setEditing(step.id)}>✏️ Edit step</button>
                    </>
                  )}
                  <NotesBox itemId={step.id} rows={3} />
                  <button className={`btn ${done ? 'ghost' : 'primary'} wide`} onClick={() => {
                    setDone(step.id, !done)
                    if (!done) setOpen(project.steps[i + 1]?.id)
                  }}>
                    {done ? '✅ Done (tap to undo)' : 'Step done'}
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
