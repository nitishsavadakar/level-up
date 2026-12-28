// One topic as a step-by-step lesson: a short real-life story, Step 1 of N with a key takeaway each,
// a quick check beside it (quiz + model answer + interview tip), links, my notes and Done.
// ✏️ Edit changes everything (text, story, steps, quiz, tip); it is saved to my database.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { LessonStep, QuizQuestion, Topic } from '../lib/content'
import { useData } from '../lib/data'
import { useLibrary } from '../lib/library'
import { NotesBox } from '../components/NotesBox'
import { SyncBadge } from '../components/SyncBadge'
import { QuickCheck, StepCard, StepTabs, stepsOf } from '../components/StepLesson'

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
  const [steps, setSteps] = useState<LessonStep[]>(topic.steps ?? [])
  const [quiz, setQuiz] = useState<QuizQuestion[]>(topic.quiz ?? [])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<typeof d>) => setD((x) => ({ ...x, ...patch }))
  const setStep = (i: number, p: Partial<LessonStep>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const setQ = (i: number, p: Partial<QuizQuestion>) => setQuiz((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const save = async () => {
    if (!d.title.trim()) return setMsg('The title cannot be empty.')
    setBusy(true)
    const { links, ...rest } = d
    const err = await saveTopic({
      ...rest,
      title: d.title.trim(),
      minutes: Number(d.minutes) || 0,
      resources: textToLinks(links),
      steps: steps.filter((s) => s.title.trim() || s.body.trim()),
      quiz: quiz.filter((q) => q.q.trim() && q.options.filter(Boolean).length >= 2),
    })
    setBusy(false)
    if (err) return setMsg(`Not saved: ${err}`)
    onClose()
  }

  return (
    <article className="card editor">
      <h2 className="card-title">✏️ Edit lesson</h2>
      <label className="field"><span>Title</span><input value={d.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="field"><span>Minutes</span><input inputMode="numeric" value={String(d.minutes)} onChange={(e) => set({ minutes: Number(e.target.value.replace(/\D/g, '')) })} /></label>
      <label className="field"><span>Story (a short real situation that opens the lesson)</span><textarea rows={3} value={d.story ?? ''} onChange={(e) => set({ story: e.target.value })} /></label>

      <h3>Steps</h3>
      <p className="muted small">With no steps, the text below is shown as steps (one per ## heading).</p>
      {steps.map((s, i) => (
        <div key={i} className="edit-block">
          <div className="toolbar"><strong>Step {i + 1}</strong><button className="icon-btn danger" title="Delete step" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>🗑</button></div>
          <label className="field"><span>Title</span><input value={s.title} onChange={(e) => setStep(i, { title: e.target.value })} /></label>
          <label className="field"><span>Explanation (**bold**, - list, tables with |, code with ```)</span><textarea rows={8} value={s.body} onChange={(e) => setStep(i, { body: e.target.value })} /></label>
          <label className="field"><span>Key takeaway</span><input value={s.takeaway ?? ''} onChange={(e) => setStep(i, { takeaway: e.target.value })} /></label>
        </div>
      ))}
      <button className="btn small" onClick={() => setSteps([...steps, { title: '', body: '', takeaway: '' }])}>+ Add step</button>

      <h3>Quick check questions</h3>
      {quiz.map((q, i) => (
        <div key={i} className="edit-block">
          <div className="toolbar"><strong>Question {i + 1}</strong><button className="icon-btn danger" title="Delete question" onClick={() => setQuiz(quiz.filter((_, j) => j !== i))}>🗑</button></div>
          <label className="field"><span>Question</span><textarea rows={2} value={q.q} onChange={(e) => setQ(i, { q: e.target.value })} /></label>
          <label className="field"><span>Options, one per line</span><textarea rows={3} value={q.options.join('\n')} onChange={(e) => setQ(i, { options: e.target.value.split('\n') })} /></label>
          <label className="field"><span>Right option (A, B, C …)</span><input value={String.fromCharCode(65 + q.answer)} maxLength={1} onChange={(e) => { const n = e.target.value.toUpperCase().charCodeAt(0) - 65; if (n >= 0 && n < 26) setQ(i, { answer: n }) }} /></label>
          <label className="field"><span>Why (shown after answering)</span><textarea rows={2} value={q.why} onChange={(e) => setQ(i, { why: e.target.value })} /></label>
        </div>
      ))}
      <button className="btn small" onClick={() => setQuiz([...quiz, { q: '', options: ['', '', ''], answer: 0, why: '' }])}>+ Add question</button>

      <label className="field"><span>Interview tip</span><textarea rows={2} value={d.tip ?? ''} onChange={(e) => set({ tip: e.target.value })} /></label>
      <label className="field"><span>Open question to answer aloud</span><textarea rows={2} value={d.check ?? ''} onChange={(e) => set({ check: e.target.value })} /></label>
      <label className="field"><span>Model answer (put it in your own words)</span><textarea rows={4} value={d.answer ?? ''} onChange={(e) => set({ answer: e.target.value })} /></label>
      <label className="field"><span>Text (used for steps when none are written; ## starts a step)</span><textarea rows={10} value={d.body} onChange={(e) => set({ body: e.target.value })} /></label>
      <label className="field"><span>Links, one per line: title | https://…</span><textarea rows={3} value={d.links} onChange={(e) => set({ links: e.target.value })} /></label>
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
  if (!topic) return <div className="page"><p>{ready ? 'Topic not found.' : 'Loading…'} <Link to="/learn">Back to Learn</Link></p></div>
  return <TopicLesson key={topic.id} topic={topic} tracks={tracks} />
}

function TopicLesson({ topic, tracks }: { topic: Topic; tracks: ReturnType<typeof useLibrary>['tracks'] }) {
  const { progress, setDone } = useData()
  const [editing, setEditing] = useState(false)
  const [at, setAt] = useState(0)
  const navigate = useNavigate()
  // Back goes to where I came from (e.g. the project step), or to Learn if the topic was opened directly.
  const canGoBack = (window.history.state?.idx ?? 0) > 0

  const done = Boolean(progress[topic.id])
  const track = tracks.find((t) => t.id === topic.track)
  const siblings = track?.topics ?? []
  const next = siblings[siblings.findIndex((t) => t.id === topic.id) + 1]
  const steps = stepsOf(topic)
  const pick = (i: number) => {
    setAt(i)
    document.querySelector('.step-tabs')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const finish = (
    <button className={`btn small ${done ? 'ghost' : 'primary'}`} onClick={() => setDone(topic.id, !done)}>
      {done ? '✅ Learned (tap to undo)' : '✓ I understood it'}
    </button>
  )

  return (
    <div className="page topic">
      <header className="lesson-head">
        <div className="lesson-head-top">
          {canGoBack
            ? <button className="back link-btn" onClick={() => navigate(-1)}>← Back</button>
            : <Link to="/learn" className="back">← Learn</Link>}
          <span className="badge">{track?.title ?? `Track ${topic.track}`} · {topic.minutes} min</span>
        </div>
        <h1>{topic.title}</h1>
        {topic.story && <p className="story">{topic.story}</p>}
        <div className="lesson-head-actions">
          <SyncBadge />
          {!editing && <button className="btn ghost small" onClick={() => setEditing(true)}>✏️ Edit</button>}
        </div>
      </header>

      {editing ? (
        <TopicEditor topic={topic} onClose={() => setEditing(false)} />
      ) : (
        <div className="lesson-layout">
          <div className="lesson-main">
            <StepTabs steps={steps} at={at} onPick={pick} />
            <StepCard steps={steps} at={at} onPick={pick} last={finish} />
            {done && next && at + 1 >= steps.length && (
              <Link className="btn ghost wide" to={`/learn/topic/${next.slug}`}>Next lesson: {next.title} →</Link>
            )}
          </div>
          <div className="lesson-side">
            <QuickCheck topic={topic} />
            {topic.resources.length > 0 && (
              <section className="card">
                <h2 className="card-title">🔗 Go deeper</h2>
                <ul className="plain-list">
                  {topic.resources.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a></li>)}
                </ul>
              </section>
            )}
            <section className="card notes-card">
              <h2 className="card-title">My notes</h2>
              <NotesBox itemId={topic.id} rows={5} />
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
