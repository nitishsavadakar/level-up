// A topic as a step-by-step lesson: Step 1 of N with tabs, a key takeaway per step, Previous / Next,
// and a quick check beside it (multiple choice with instant feedback, or the self-check question).
// Topics without written steps are split into steps at their "## " headings.
import { useState } from 'react'
import type { LessonStep, QuizQuestion, Topic } from '../lib/content'
import { Markdown } from './Markdown'

export function stepsOf(topic: Topic): LessonStep[] {
  if (topic.steps?.length) return topic.steps
  const parts = topic.body.split(/^## /m).map((p) => p.trim()).filter(Boolean)
  if (parts.length <= 1) return [{ title: topic.title, body: topic.body }]
  return parts.map((p) => {
    const nl = p.indexOf('\n')
    return { title: nl === -1 ? p : p.slice(0, nl).trim(), body: nl === -1 ? '' : p.slice(nl + 1).trim() }
  })
}

export function StepTabs({ steps, at, onPick }: { steps: LessonStep[]; at: number; onPick: (i: number) => void }) {
  return (
    <div className="step-tabs" role="tablist" aria-label="Lesson steps">
      {steps.map((s, i) => (
        <button key={i} role="tab" aria-selected={i === at} title={s.title} className={`step-tab${i === at ? ' active' : ''}${i < at ? ' seen' : ''}`} onClick={() => onPick(i)}>
          Step {i + 1}
        </button>
      ))}
    </div>
  )
}

export function StepCard({ steps, at, onPick, last }: { steps: LessonStep[]; at: number; onPick: (i: number) => void; last?: React.ReactNode }) {
  const s = steps[at]
  return (
    <article className="card step-card">
      <p className="step-count">Step {at + 1} of {steps.length}</p>
      <h2 className="step-title">{s.title}</h2>
      <Markdown text={s.body} />
      {s.takeaway && (
        <div className="takeaway">
          <span aria-hidden="true">💡</span>
          <p><strong>Key takeaway:</strong> {s.takeaway}</p>
        </div>
      )}
      <div className="step-nav">
        <button className="btn ghost small" disabled={at === 0} onClick={() => onPick(at - 1)}>← Previous</button>
        {at + 1 < steps.length
          ? <button className="btn primary small" onClick={() => onPick(at + 1)}>Next step →</button>
          : last}
      </div>
    </article>
  )
}

function Question({ q, n }: { q: QuizQuestion; n: number }) {
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <div className="quiz-q">
      <p className="quiz-text"><span className="muted small">{n}.</span> {q.q}</p>
      <div className="quiz-options">
        {q.options.map((o, i) => {
          const state = picked === null ? '' : i === q.answer ? ' right' : i === picked ? ' wrong' : ' dim'
          return (
            <button key={i} className={`quiz-option${state}`} disabled={picked !== null} onClick={() => setPicked(i)}>
              <span className="quiz-letter">{String.fromCharCode(65 + i)}</span>
              <span>{o}</span>
            </button>
          )
        })}
      </div>
      {picked !== null && (
        <p className={`quiz-why ${picked === q.answer ? 'ok' : 'warn'}`}>
          <strong>{picked === q.answer ? '✓ Right.' : `✗ Not quite. The answer is ${String.fromCharCode(65 + q.answer)}.`}</strong> {q.why}
          {' '}<button className="link-btn small" onClick={() => setPicked(null)}>Try again</button>
        </p>
      )}
    </div>
  )
}

export function QuickCheck({ topic }: { topic: Topic }) {
  const [show, setShow] = useState(false)
  if (!topic.quiz?.length && !topic.check && !topic.tip) return null
  return (
    <aside className="card quick-check">
      <p className="step-count">Quick check</p>
      {topic.quiz?.map((q, i) => <Question key={i} q={q} n={i + 1} />)}
      {topic.check && (
        <div className="quiz-q">
          <p className="quiz-text">{topic.quiz?.length ? <span className="muted small">Say it aloud: </span> : null}{topic.check}</p>
          {topic.answer && (show
            ? <p className="answer">{topic.answer}</p>
            : <button className="btn ghost small" onClick={() => setShow(true)}>Show model answer</button>)}
        </div>
      )}
      {topic.tip && <p className="interview-tip"><strong>Interview tip:</strong> {topic.tip}</p>}
    </aside>
  )
}
