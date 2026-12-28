// One topic: explanation, why it matters, resources, hands-on step, self-check, notes, Done.
// ✏️ Edit changes the topic itself (title, text, links, question, answer); it is saved to my database.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Topic } from '../lib/content'
import { useData } from '../lib/data'
import { useLibrary } from '../lib/library'
import { Markdown } from '../components/Markdown'
import { NotesBox } from '../components/NotesBox'
import { SyncBadge } from '../components/SyncBadge'

const linksToText = (t: Topic) => t.resources.map((r) => `${r.title} | ${r.url}`).join('\n')
const textToLinks = (s: string) =>
  s
    .split('\n')
    .map((line) => line.split('|').map((x) => x.trim()))
    .filter(([title, url]) => title && url)
    .map(([title, url]) => ({ title, url }))

function TopicEditor({ topic, onClose }: { topic: Topic; onClose: () => void }) {
  const { saveTopic } = useLibrary()
  const [d, setD] = useState({ ...topic, links: linksToText(topic) })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<typeof d>) => setD((x) => ({ ...x, ...patch }))

  const save = async () => {
    if (!d.title.trim()) return setMsg('The title cannot be empty.')
    setBusy(true)
    const { links, ...rest } = d
    const err = await saveTopic({ ...rest, title: d.title.trim(), minutes: Number(d.minutes) || 0, resources: textToLinks(links) })
    setBusy(false)
    if (err) return setMsg(`Not saved: ${err}`)
    onClose()
  }

  return (
    <article className="card editor">
      <h2 className="card-title">✏️ Edit topic</h2>
      <label className="field"><span>Title</span><input value={d.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="field"><span>Minutes</span><input inputMode="numeric" value={String(d.minutes)} onChange={(e) => set({ minutes: Number(e.target.value.replace(/\D/g, '')) })} /></label>
      <label className="field"><span>Text (## starts a heading, **bold**, - list)</span><textarea rows={14} value={d.body} onChange={(e) => set({ body: e.target.value })} /></label>
      <label className="field"><span>Links, one per line: title | https://…</span><textarea rows={3} value={d.links} onChange={(e) => set({ links: e.target.value })} /></label>
      <label className="field"><span>Question</span><textarea rows={2} value={d.check ?? ''} onChange={(e) => set({ check: e.target.value })} /></label>
      <label className="field"><span>Answer (put it in your own words)</span><textarea rows={5} value={d.answer ?? ''} onChange={(e) => set({ answer: e.target.value })} /></label>
      <div className="toolbar">
        <button className="btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : '💾 Save'}</button>
        <button className="btn small" onClick={onClose}>Cancel</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>
    </article>
  )
}

export function TopicPage() {
  const { slug = '' } = useParams()
  const { findTopic, tracks, ready } = useLibrary()
  const topic = findTopic(slug)
  const { progress, setDone } = useData()
  const [showAnswer, setShowAnswer] = useState(false)
  const [editing, setEditing] = useState(false)
  const navigate = useNavigate()
  // Back goes to where I came from (e.g. the project step), or to Learn if the topic was opened directly.
  const canGoBack = (window.history.state?.idx ?? 0) > 0

  if (!topic) return <div className="page"><p>{ready ? 'Topic not found.' : 'Loading…'} <Link to="/learn">Back to Learn</Link></p></div>

  const done = Boolean(progress[topic.id])
  const siblings = tracks.find((t) => t.id === topic.track)?.topics ?? []
  const next = siblings[siblings.findIndex((t) => t.id === topic.id) + 1]

  return (
    <div className="page topic">
      <header className="page-header">
        <div>
          {canGoBack
            ? <button className="back link-btn" onClick={() => navigate(-1)}>← Back</button>
            : <Link to="/learn" className="back">← Learn</Link>}
          <h1>{topic.title}</h1>
          <p className="muted small">Track {topic.track} · about {topic.minutes} min · <SyncBadge /></p>
        </div>
        {!editing && <button className="btn ghost small" onClick={() => setEditing(true)}>✏️ Edit</button>}
      </header>

      <div className="topic-layout">
        {editing ? (
          <TopicEditor topic={topic} onClose={() => setEditing(false)} />
        ) : (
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
        )}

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
