// One topic: explanation, why it matters, resources, hands-on step, self-check, notes, Done.
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { findTopic, tracks } from '../lib/content'
import { useData } from '../lib/data'
import { Markdown } from '../components/Markdown'
import { NotesBox } from '../components/NotesBox'
import { SyncBadge } from '../components/SyncBadge'

export function TopicPage() {
  const { slug = '' } = useParams()
  const topic = findTopic(slug)
  const { progress, setDone } = useData()
  const [showAnswer, setShowAnswer] = useState(false)

  if (!topic) return <div className="page"><p>Topic not found. <Link to="/learn">Back to Learn</Link></p></div>

  const done = Boolean(progress[topic.id])
  const siblings = tracks.find((t) => t.id === topic.track)?.topics ?? []
  const next = siblings[siblings.indexOf(topic) + 1]

  return (
    <div className="page topic">
      <header className="page-header">
        <div>
          <Link to="/learn" className="back">← Learn</Link>
          <h1>{topic.title}</h1>
          <p className="muted small">Track {topic.track} · about {topic.minutes} min · <SyncBadge /></p>
        </div>
      </header>

      <div className="topic-layout">
        <article className="card">
          <Markdown text={topic.body} />

          {topic.resources.length > 0 && (
            <>
              <h2>Resources</h2>
              <ul>
                {topic.resources.map((r) => (
                  <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">🔗 {r.title}</a></li>
                ))}
              </ul>
            </>
          )}

          {topic.check && (
            <div className="check">
              <h2>Check yourself</h2>
              <p>{topic.check}</p>
              {topic.answer && (showAnswer
                ? <p className="answer">{topic.answer}</p>
                : <button className="btn ghost" onClick={() => setShowAnswer(true)}>Show answer</button>)}
            </div>
          )}
        </article>

        <aside className="card notes-card">
          <h2 className="card-title">My notes</h2>
          <NotesBox itemId={topic.id} rows={8} />
          <button className={`btn ${done ? 'ghost' : 'primary'} wide`} onClick={() => setDone(topic.id, !done)}>
            {done ? '✅ Done (tap to undo)' : 'Mark as done'}
          </button>
          {done && next && <Link className="btn ghost wide" to={`/learn/topic/${next.slug}`}>Next: {next.title} →</Link>}
        </aside>
      </div>
    </div>
  )
}
