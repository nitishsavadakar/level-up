// The dashboard: today's focus, current topic, next project step, job pipeline.
import { Link } from 'react-router'
import { useData, percentDone } from '../lib/data'
import { currentTopic, nextStep } from '../lib/next'
import { useLibrary } from '../lib/library'
import { supabase } from '../lib/supabase'
import { ProgressBar } from '../components/ProgressBar'
import { SyncBadge } from '../components/SyncBadge'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function Home() {
  const { progress } = useData()
  const { tracks, projects } = useLibrary()
  const topic = currentTopic(tracks, progress)
  const step = nextStep(projects, progress)

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>{greeting()}, Nitish</h1>
          <SyncBadge />
        </div>
        <button className="btn ghost small" onClick={() => supabase.auth.signOut()}>Log out</button>
      </header>

      <div className="grid">
        <section className="card">
          <h2 className="card-title">Today</h2>
          <ul className="today">
            {topic && <li>📘 Topic: {topic.topic.title}</li>}
            {step && <li>🛠 {step.project.title}: {step.step.title}</li>}
            {!topic && !step && <li>Everything in Learn is done 🎉</li>}
          </ul>
          <p className="muted small">Your own daily tasks arrive with the Plans module.</p>
        </section>

        <section className="card">
          <h2 className="card-title">📘 Current topic</h2>
          {topic ? (
            <>
              <p className="big">{topic.topic.title}</p>
              <ProgressBar percent={percentDone(topic.track.topics.map((t) => t.id), progress)} label={topic.track.title} />
              <Link className="btn primary" to={`/learn/topic/${topic.topic.slug}`}>Continue →</Link>
            </>
          ) : (
            <p className="muted">All topics done.</p>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">🛠 Next project step</h2>
          {step ? (
            <>
              <p className="big">Step {step.index + 1}: {step.step.title}</p>
              <ProgressBar percent={percentDone(step.project.steps.map((s) => s.id), progress)} label={step.project.title} />
              <Link className="btn primary" to={`/learn/project/${step.project.slug}#${step.step.id}`}>Open step →</Link>
            </>
          ) : (
            <p className="muted">All project steps done.</p>
          )}
        </section>

        <section className="card soon-card">
          <h2 className="card-title">💼 Job pipeline</h2>
          <p className="muted">Coming with the Jobs module.</p>
        </section>
      </div>
    </div>
  )
}
