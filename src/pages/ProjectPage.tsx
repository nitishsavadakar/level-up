// One project as a checklist: tap a step to open it (instructions, expected result, notes, Done).
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { findProject } from '../lib/content'
import { useData, percentDone } from '../lib/data'
import { Markdown } from '../components/Markdown'
import { NotesBox } from '../components/NotesBox'
import { ProgressBar } from '../components/ProgressBar'
import { SyncBadge } from '../components/SyncBadge'

export function ProjectPage() {
  const { slug = '' } = useParams()
  const { hash } = useLocation()
  const project = findProject(slug)
  const { progress, setDone } = useData()
  const firstOpen = project?.steps.find((s) => !progress[s.id])?.id
  const [open, setOpen] = useState<string | undefined>(decodeURIComponent(hash.slice(1)) || firstOpen)

  const initialOpen = useRef(open)
  useEffect(() => {
    // scroll to the open step once, when the page opens
    if (initialOpen.current) document.getElementById(initialOpen.current)?.scrollIntoView({ block: 'start' })
  }, [])

  if (!project) return <div className="page"><p>Project not found. <Link to="/learn?tab=projects">Back</Link></p></div>

  const ids = project.steps.map((s) => s.id)

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/learn?tab=projects" className="back">← Projects</Link>
          <h1>{project.title}</h1>
          <SyncBadge />
        </div>
      </header>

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
                <span className="grow">{i + 1}. {step.title}</span>
                <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              </button>
              {isOpen && (
                <div className="step-body">
                  <Markdown text={step.body} />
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
