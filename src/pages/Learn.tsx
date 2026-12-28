// Module 1 overview: learning tracks (topics) and projects (step checklists), with progress.
import { Link, useSearchParams } from 'react-router'
import { useLibrary } from '../lib/library'
import { useData, percentDone } from '../lib/data'
import { ProgressBar } from '../components/ProgressBar'

export function Learn() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'projects' ? 'projects' : 'tracks'
  const { progress } = useData()
  const { tracks, projects, error } = useLibrary()

  return (
    <div className="page">
      <header className="page-header">
        <h1>Learn</h1>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'tracks'} className={tab === 'tracks' ? 'active' : ''} onClick={() => setParams({})}>Tracks</button>
          <button role="tab" aria-selected={tab === 'projects'} className={tab === 'projects' ? 'active' : ''} onClick={() => setParams({ tab: 'projects' })}>Projects</button>
        </div>
      </header>

      {error && <p className="error">Private topics could not load: {error}</p>}
      {tab === 'tracks' &&
        tracks.map((track) => {
          const ids = track.topics.map((t) => t.id)
          const firstOpen = track.topics.find((t) => !progress[t.id])
          return (
            <section key={track.id} className="card">
              <h2 className="card-title">Track {track.id} · {track.title}</h2>
              {track.description && <p className="muted small">{track.description}</p>}
              <ProgressBar percent={percentDone(ids, progress)} label={`${ids.filter((id) => progress[id]).length}/${ids.length}`} />
              <ul className="list">
                {track.topics.map((topic) => (
                  <li key={topic.id}>
                    <Link to={`/learn/topic/${topic.slug}`} className="list-row">
                      <span className="status" aria-label={progress[topic.id] ? 'done' : 'open'}>
                        {progress[topic.id] ? '✅' : topic === firstOpen ? '●' : '○'}
                      </span>
                      <span className="grow">{topic.title}</span>
                      <span className="muted small">{topic.minutes} min</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}

      {tab === 'projects' &&
        projects.map((project) => {
          const ids = project.steps.map((s) => s.id)
          return (
            <Link key={project.slug} to={`/learn/project/${project.slug}`} className="card card-link">
              <h2 className="card-title">{project.title}</h2>
              <p className="muted small">{project.summary}</p>
              <ProgressBar percent={percentDone(ids, progress)} label={`${ids.filter((id) => progress[id]).length}/${ids.length} steps`} />
            </Link>
          )
        })}
    </div>
  )
}
