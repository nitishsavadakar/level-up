// German: practise A1 → B1 by writing English sentences in German, lesson by lesson.
// Home: quick test (where to start), continue, all lessons, review of mistakes, my answers.
// Lesson: first what it teaches (grammar, words), then the sentences one by one, then a score.
import { useMemo, useRef, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { compare, askAi, testItems, useGerman, type AiResult, type Attempt, type German as G, type Lesson, type Sentence } from '../lib/german'
import { SentenceTrainer, Parts, UmlautBar, type TrainItem } from '../components/SentenceTrainer'
import { Markdown } from '../components/Markdown'
import { ProgressBar } from '../components/ProgressBar'

const LEVELS = ['A1', 'A2', 'B1']

export function German() {
  const g = useGerman()
  if (g.loading && !g.lessons.length) return <div className="page"><p>Loading your lessons…</p></div>
  if (!g.lessons.length) return <div className="page"><p className="error">{g.error || 'No lessons found.'}</p></div>
  return (
    <Routes>
      <Route index element={<Home g={g} />} />
      <Route path="test" element={<Test g={g} />} />
      <Route path="review" element={<Review g={g} />} />
      <Route path="answers" element={<Answers g={g} />} />
      <Route path="lesson/:id" element={<LessonRoute g={g} />} />
    </Routes>
  )
}

// Share of a lesson's sentences whose latest answer was right.
function score(g: G, l: Lesson) {
  const s = l.data.sentences ?? []
  const done = s.filter((x) => g.latest.has(`${l.id}|${x.id}`))
  const right = done.filter((x) => g.latest.get(`${l.id}|${x.id}`)?.correct)
  return { total: s.length, done: done.length, right: right.length }
}

function wrongItems(g: G): TrainItem[] {
  const out: TrainItem[] = []
  for (const l of g.lessons) for (const s of l.data.sentences ?? []) if (g.latest.get(`${l.id}|${s.id}`)?.correct === false) out.push({ lesson: l, sentence: s })
  return out
}

function Home({ g }: { g: G }) {
  const tested = g.attempts.some((a) => a.mode === 'test')
  const next = g.lessons.find((l) => l.kind !== 'drill' && score(g, l).done < score(g, l).total) ?? g.lessons[0]
  const wrong = wrongItems(g).length
  const [open, setOpen] = useState<string>(next.level)

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>German 🇩🇪</h1>
          <p className="muted small">Read the English, write it in German, check. A1 → A2 → B1.</p>
        </div>
      </header>

      <div className="grid">
        {!tested && (
          <section className="card">
            <h2 className="card-title">🧭 Quick test first</h2>
            <p className="muted small">30 sentences from A1 to B1 (about 15 min). The app then suggests where to start. You can stop any time.</p>
            <Link className="btn primary" to="/german/test">Start the test</Link>
          </section>
        )}
        <section className="card">
          <h2 className="card-title">▶️ Continue</h2>
          <p><strong>{next.id}</strong> · {next.title}</p>
          <Link className="btn primary" to={`/german/lesson/${next.id}`}>Open lesson →</Link>
        </section>
        <section className="card">
          <h2 className="card-title">🔁 Review</h2>
          <p className="muted small">{wrong ? `${wrong} sentences you got wrong last time.` : 'No mistakes waiting.'}</p>
          {wrong > 0 && <Link className="btn" to="/german/review">Practise mistakes</Link>}
          <p><Link to="/german/answers">📝 My answers (edit or delete)</Link></p>
          {tested && <p><Link to="/german/test">Take the quick test again</Link></p>}
        </section>
      </div>

      {LEVELS.map((lv) => {
        const ls = g.lessons.filter((l) => l.level === lv)
        const sents = ls.flatMap((l) => (l.data.sentences ?? []).map((s) => `${l.id}|${s.id}`))
        const right = sents.filter((k) => g.latest.get(k)?.correct).length
        return (
          <section key={lv} className="card">
            <button className="link-row" onClick={() => setOpen(open === lv ? '' : lv)} aria-expanded={open === lv}>
              <h2 className="card-title grow">Level {lv}</h2>
              <span aria-hidden="true">{open === lv ? '▾' : '▸'}</span>
            </button>
            <ProgressBar percent={sents.length ? Math.round((right / sents.length) * 100) : 0} label={`${right}/${sents.length} sentences right`} />
            {open === lv && (
              <ul className="list">
                {ls.map((l) => {
                  const sc = score(g, l)
                  const icon = l.kind === 'box' ? '📙' : l.kind === 'drill' ? '✍️' : sc.total && sc.right === sc.total ? '✅' : sc.done ? '●' : '○'
                  return (
                    <li key={l.id}>
                      <Link to={`/german/lesson/${l.id}`} className="list-row">
                        <span className="status">{icon}</span>
                        <span className="grow">{l.kind === 'lesson' ? `${l.id} · ` : ''}{l.title}</span>
                        {sc.total > 0 && <span className="muted small">{sc.right}/{sc.total}</span>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function Summary({ results, again, back }: { results: { correct: boolean }[]; again?: () => void; back: () => void }) {
  const right = results.filter((r) => r.correct).length
  return (
    <section className="card">
      <h2 className="card-title">Done: {right} / {results.length} right</h2>
      <p className="muted small">{results.length - right ? 'The wrong ones are waiting in Review.' : 'All right. Well done!'}</p>
      <div className="toolbar">
        {again && <button className="btn" onClick={again}>Practise again</button>}
        <button className="btn primary" onClick={back}>Back</button>
      </div>
    </section>
  )
}

// A fresh lesson page (intro first) whenever the lesson changes.
function LessonRoute({ g }: { g: G }) {
  const { id = '' } = useParams()
  return <LessonPage key={id} g={g} />
}

function LessonPage({ g }: { g: G }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const lesson = g.lessons.find((l) => l.id === id)
  const [phase, setPhase] = useState<'intro' | 'practice' | 'done' | 'edit'>('intro')
  const [results, setResults] = useState<{ correct: boolean }[]>([])
  const [run, setRun] = useState(0)
  if (!lesson) return <div className="page"><p>Lesson not found. <Link to="/german">Back</Link></p></div>

  const i = g.lessons.indexOf(lesson)
  const prev = g.lessons[i - 1]
  const next = g.lessons[i + 1]
  const d = lesson.data
  const items: TrainItem[] = (d.sentences ?? []).map((s) => ({ lesson, sentence: s }))

  const editSentence = async (_it: TrainItem, s: Sentence) =>
    g.saveLesson({ ...lesson, data: { ...d, sentences: (d.sentences ?? []).map((x) => (x.id === s.id ? s : x)) } })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/german" className="back">← German</Link>
          <h1>{lesson.kind === 'lesson' ? `${lesson.id} · ` : ''}{lesson.title}</h1>
          {d.meta && <p className="muted small">{d.meta}</p>}
        </div>
        {phase === 'intro' && lesson.kind !== 'drill' && <button className="btn ghost small" onClick={() => setPhase('edit')}>✏️ Edit</button>}
      </header>

      {phase === 'intro' && (
        <>
          {lesson.kind === 'box' && d.body && <section className="card"><Markdown text={d.body} /></section>}
          {lesson.kind === 'lesson' && (
            <section className="card">
              <h2 className="card-title">📘 What you practise here</h2>
              <ul>{(d.grammar ?? []).map((x) => <li key={x}>{x}</li>)}</ul>
              {!!d.words?.length && (
                <details>
                  <summary><strong>New words ({d.words.length})</strong></summary>
                  <table className="data-table words">
                    <tbody>{d.words.map((w) => <tr key={w.de}><td><strong>{w.de}</strong></td><td className="muted">{w.forms}</td><td>{w.en}</td></tr>)}</tbody>
                  </table>
                </details>
              )}
            </section>
          )}
          {lesson.kind === 'drill' ? (
            <Drill g={g} lesson={lesson} />
          ) : items.length > 0 && (
            <section className="card">
              <p>{items.length} sentences. For each: read the English, write the German, then check.</p>
              <button className="btn primary" onClick={() => setPhase('practice')}>Start practice</button>
            </section>
          )}
          {lesson.kind === 'lesson' && (d.turn || d.speak?.length) && (
            <section className="card">
              {d.turn && <><h2 className="card-title">✍️ Your turn</h2><p>{d.turn}</p><p className="muted small">Write it in a drill or your notebook; the AI can check free writing in the drills.</p></>}
              {!!d.speak?.length && <><h2 className="card-title">🗣 Speak (answer aloud)</h2><ul>{d.speak.map((x) => <li key={x}>{x}</li>)}</ul></>}
            </section>
          )}
        </>
      )}

      {phase === 'practice' && (
        <SentenceTrainer key={run} items={items} mode="practice" g={g} onEditSentence={editSentence}
          onDone={(r) => { setResults(r); setPhase('done') }} />
      )}
      {phase === 'done' && <Summary results={results} again={() => { setRun(run + 1); setPhase('practice') }} back={() => setPhase('intro')} />}
      {phase === 'edit' && <LessonEditor g={g} lesson={lesson} onClose={() => setPhase('intro')} />}

      <div className="toolbar lesson-nav">
        {prev && <button className="btn ghost small" onClick={() => { setPhase('intro'); navigate(`/german/lesson/${prev.id}`) }}>← {prev.kind === 'lesson' ? prev.id : prev.title.slice(0, 24)}</button>}
        {next && <button className="btn ghost small" onClick={() => { setPhase('intro'); navigate(`/german/lesson/${next.id}`) }}>{next.kind === 'lesson' ? next.id : next.title.slice(0, 24)} →</button>}
      </div>
    </div>
  )
}

function LessonEditor({ g, lesson, onClose }: { g: G; lesson: Lesson; onClose: () => void }) {
  const [title, setTitle] = useState(lesson.title)
  const [rows, setRows] = useState<Sentence[]>(lesson.data.sentences ?? [])
  const [msg, setMsg] = useState('')
  const set = (i: number, patch: Partial<Sentence>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const save = async () => {
    const clean = rows.filter((r) => r.en.trim() && r.de.trim())
    const err = await g.saveLesson({ ...lesson, title: title.trim() || lesson.title, data: { ...lesson.data, sentences: clean } })
    if (err) return setMsg(`Not saved: ${err}`)
    onClose()
  }
  return (
    <section className="card editor">
      <h2 className="card-title">✏️ Edit lesson</h2>
      <label className="field"><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {rows.map((r, i) => (
        <div key={r.id} className="sentence-edit">
          <span className="muted small">{i + 1}</span>
          <textarea rows={2} aria-label={`Sentence ${i + 1} English`} value={r.en} onChange={(e) => set(i, { en: e.target.value })} placeholder="English" />
          <textarea rows={2} lang="de" aria-label={`Sentence ${i + 1} German`} value={r.de} onChange={(e) => set(i, { de: e.target.value })} placeholder="Deutsch (correct answer)" />
          <button className="icon-btn danger" title="Delete sentence" onClick={() => setRows(rows.filter((_, j) => j !== i))}>🗑</button>
        </div>
      ))}
      <div className="toolbar">
        <button className="btn small" onClick={() => setRows([...rows, { id: `s${Date.now()}`, en: '', de: '' }])}>+ Add sentence</button>
        <button className="btn small primary" onClick={save}>💾 Save</button>
        <button className="btn small" onClick={onClose}>Cancel</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>
    </section>
  )
}

// Tense drill: free writing (5 past, 5 present, 5 future). Saved; the AI can check each sentence.
function Drill({ g, lesson }: { g: G; lesson: Lesson }) {
  const d = lesson.data
  const [tense, setTense] = useState('Past')
  const [text, setText] = useState('')
  const [ai, setAi] = useState<AiResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  const mine = g.attempts.filter((a) => a.lesson_id === lesson.id)
  const count = (t: string) => mine.filter((a) => a.prompt === t).length

  const save = (feedback = '', correct: boolean | null = null) => {
    if (!text.trim()) return
    g.saveAttempt({ lesson_id: lesson.id, sentence_id: '', mode: 'drill', prompt: tense, answer: text.trim(), correct, feedback })
    setText('')
    setAi(null)
  }
  const check = async () => {
    setBusy(true)
    setErr('')
    try {
      setAi(await askAi({ en: '', model: '', answer: text, level: lesson.level, task: `${d.task} This sentence should be in the ${tense.toLowerCase()} tense.` }))
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <section className="card">
      <h2 className="card-title">✍️ {d.task}</h2>
      {(d.tips ?? []).map((t) => <p key={t} className="muted small">{t}</p>)}
      <details>
        <summary><strong>Examples</strong></summary>
        <ul>{(d.examples ?? []).map((e) => <li key={e.de}><span className="muted small">{e.tense}:</span> {e.de} <span className="muted">– {e.en}</span></li>)}</ul>
      </details>
      <div className="tabs" role="tablist">
        {['Past', 'Present', 'Future'].map((t) => (
          <button key={t} role="tab" aria-selected={tense === t} className={tense === t ? 'active' : ''} onClick={() => setTense(t)}>{t} ({count(t)}/5)</button>
        ))}
      </div>
      <textarea ref={box} className="answer-box" lang="de" rows={2} spellCheck={false} placeholder={`One ${tense.toLowerCase()} sentence auf Deutsch …`} value={text} onChange={(e) => { setText(e.target.value); setAi(null) }} />
      <UmlautBar target={box} onInsert={setText} />
      {ai && (
        <div className={`ai-box ${ai.correct ? 'ok' : 'warn'}`}>
          <strong>{ai.correct ? '🤖 Correct German.' : '🤖 Not quite.'}</strong>
          {ai.corrected && !ai.correct && <p className="model-de">→ {ai.corrected}</p>}
          <p>{ai.explanation}</p>
        </div>
      )}
      {err && <p className="error">{err}</p>}
      <div className="toolbar">
        <button className="btn primary" disabled={!text.trim()} onClick={() => save(ai ? `${ai.explanation}${ai.corrected ? `\n→ ${ai.corrected}` : ''}` : '', ai ? ai.correct : null)}>💾 Save sentence</button>
        <button className="btn ghost small" disabled={!text.trim() || busy} onClick={check}>{busy ? 'Asking…' : '🤖 Check with AI'}</button>
      </div>
      {mine.length > 0 && (
        <ul className="list drill-list">
          {mine.map((a) => <li key={a.id} className="list-row"><span className="muted small">{a.prompt}</span><span className="grow">{a.answer}</span>{a.correct === true ? '✅' : a.correct === false ? '✗' : ''}</li>)}
        </ul>
      )}
    </section>
  )
}

function Test({ g }: { g: G }) {
  const navigate = useNavigate()
  const items = useMemo(() => testItems(g.lessons), [g.lessons])
  const [results, setResults] = useState<{ item: TrainItem; correct: boolean }[] | null>(null)
  if (!results) {
    return (
      <div className="page">
        <header className="page-header"><div><Link to="/german" className="back">← German</Link><h1>Quick test</h1>
          <p className="muted small">2 sentences from each unit, from easy (A1) to hard (B1). Answer honestly; skip what you don't know.</p></div></header>
        <SentenceTrainer items={items} mode="test" g={g} onDone={setResults} />
      </div>
    )
  }
  // Start at the first unit where a sentence was wrong.
  const units = [...new Set(items.map((x) => (x as { unit: number }).unit))]
  const weak = units.find((u) => results.some((r) => (r.item as { unit?: number }).unit === u && !r.correct))
    ?? (results.length < items.length ? (items[results.length] as { unit: number }).unit : undefined)
  const lessonsOnly = g.lessons.filter((l) => l.kind === 'lesson').sort((a, b) => a.sort - b.sort)
  const start = weak === undefined ? lessonsOnly.at(-1)! : lessonsOnly[weak * 5]
  const right = results.filter((r) => r.correct).length
  return (
    <div className="page">
      <header className="page-header"><div><Link to="/german" className="back">← German</Link><h1>Test result</h1></div></header>
      <section className="card">
        <h2 className="card-title">{right} / {results.length} right</h2>
        <p>Suggested start: <strong>{start.id} · {start.title}</strong> ({start.level}).</p>
        <p className="muted small">This is where your first mistakes appeared. Everything before it looks solid; you can still open any lesson.</p>
        <div className="toolbar">
          <button className="btn primary" onClick={() => navigate(`/german/lesson/${start.id}`)}>Start there →</button>
          <button className="btn" onClick={() => navigate('/german')}>Back</button>
        </div>
      </section>
    </div>
  )
}

function Review({ g }: { g: G }) {
  const navigate = useNavigate()
  const [items] = useState(() => wrongItems(g))
  const [results, setResults] = useState<{ correct: boolean }[] | null>(null)
  return (
    <div className="page">
      <header className="page-header"><div><Link to="/german" className="back">← German</Link><h1>Review mistakes</h1></div></header>
      {!items.length ? <p>No mistakes waiting. 🎉</p>
        : results ? <Summary results={results} back={() => navigate('/german')} />
        : <SentenceTrainer items={items} mode="review" g={g} onDone={setResults} />}
    </div>
  )
}

function Answers({ g }: { g: G }) {
  const [edit, setEdit] = useState<Attempt | null>(null)
  const [filter, setFilter] = useState<'all' | 'wrong'>('all')
  const list = g.attempts.filter((a) => filter === 'all' || a.correct === false).slice(0, 300)
  const model = (a: Attempt) => g.lessons.find((l) => l.id === a.lesson_id)?.data.sentences?.find((s) => s.id === a.sentence_id)?.de
  return (
    <div className="page">
      <header className="page-header">
        <div><Link to="/german" className="back">← German</Link><h1>My answers</h1>
          <p className="muted small">{g.attempts.length} answers saved. Edit or delete any of them.</p></div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button>
          <button role="tab" aria-selected={filter === 'wrong'} className={filter === 'wrong' ? 'active' : ''} onClick={() => setFilter('wrong')}>Wrong</button>
        </div>
      </header>
      <ul className="answers">
        {list.map((a) => {
          const m = model(a)
          return (
            <li key={a.id} className="card answer-card">
              {edit?.id === a.id ? (
                <div className="editor">
                  <textarea lang="de" rows={2} value={edit.answer} onChange={(e) => setEdit({ ...edit, answer: e.target.value })} />
                  <div className="toolbar">
                    <label className="small"><input type="checkbox" checked={!!edit.correct} onChange={(e) => setEdit({ ...edit, correct: e.target.checked })} /> correct</label>
                    <button className="btn small primary" onClick={() => { g.saveAttempt(edit); setEdit(null) }}>💾 Save</button>
                    <button className="btn small" onClick={() => setEdit(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="muted small">{a.lesson_id} · {a.mode} · {new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} {a.correct === true ? '✅' : a.correct === false ? '✗' : ''}</p>
                  <p>{a.prompt}</p>
                  <p className="model-de">{a.answer || <span className="muted">(no answer)</span>}</p>
                  {m && a.correct === false && <p className="small">Book: <Parts parts={compare(a.answer, m).model} /></p>}
                  {a.feedback && <p className="muted small">🤖 {a.feedback}</p>}
                  <div className="toolbar">
                    <button className="btn ghost small" onClick={() => setEdit(a)}>✏️ Edit</button>
                    <button className="btn ghost small danger" onClick={() => { if (window.confirm('Delete this answer?')) g.deleteAttempt(a.id) }}>🗑 Delete</button>
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
      {!list.length && <p className="muted">Nothing here yet.</p>}
    </div>
  )
}
