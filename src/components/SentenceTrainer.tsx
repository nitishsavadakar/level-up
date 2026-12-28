// One sentence at a time: read the English, write it in German, check, mark right or wrong, next.
// Check compares with the book answer word by word; "Ask AI" explains mistakes and accepts other correct versions.
import { useRef, useState } from 'react'
import { askAi, compare, type AiResult, type German, type Lesson, type Mode, type Part, type Sentence } from '../lib/german'

export type TrainItem = { lesson: Lesson; sentence: Sentence }

const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü']

export function Parts({ parts }: { parts: Part[] }) {
  return (
    <span className="parts">
      {parts.map((p, i) => <span key={i} className={`part ${p.kind}`}>{p.text}</span>)}
    </span>
  )
}

export function UmlautBar({ target, onInsert }: { target: React.RefObject<HTMLTextAreaElement | null>; onInsert: (v: string) => void }) {
  const insert = (ch: string) => {
    const el = target.current
    if (!el) return
    const s = el.selectionStart ?? el.value.length
    const e = el.selectionEnd ?? el.value.length
    const v = el.value.slice(0, s) + ch + el.value.slice(e)
    onInsert(v)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + 1, s + 1) })
  }
  return (
    <div className="umlauts" aria-label="Special letters">
      {UMLAUTS.map((c) => <button type="button" key={c} className="btn small" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(c)}>{c}</button>)}
    </div>
  )
}

export function SentenceTrainer({ items, mode, g, onDone, onEditSentence }: {
  items: TrainItem[]
  mode: Mode
  g: German
  onDone: (results: { item: TrainItem; correct: boolean }[]) => void
  onEditSentence?: (item: TrainItem, next: Sentence) => Promise<string>
}) {
  const [idx, setIdx] = useState(0)
  const [answer, setAnswer] = useState('')
  const [checked, setChecked] = useState(false)
  const [ai, setAi] = useState<AiResult | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiErr, setAiErr] = useState('')
  const [results, setResults] = useState<{ item: TrainItem; correct: boolean }[]>([])
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Sentence | null>(null)
  const [msg, setMsg] = useState('')
  const [edited, setEdited] = useState<Record<number, Sentence>>({}) // sentences I fixed during this round
  const box = useRef<HTMLTextAreaElement>(null)

  const item = items[idx]
  if (!item) return null
  const s = edited[idx] ?? item.sentence
  const diff = checked ? compare(answer, s.de) : null

  const reset = () => {
    setAnswer('')
    setChecked(false)
    setAi(null)
    setAiErr('')
    setEditing(false)
    setMsg('')
    requestAnimationFrame(() => box.current?.focus())
  }

  const mark = (correct: boolean) => {
    g.saveAttempt({ lesson_id: item.lesson.id, sentence_id: s.id, mode, prompt: s.en, answer: answer.trim(), correct, feedback: ai ? `${ai.explanation}${ai.corrected ? `\n→ ${ai.corrected}` : ''}` : '' })
    const next = [...results, { item, correct }]
    setResults(next)
    if (idx + 1 >= items.length) onDone(next)
    else {
      setIdx(idx + 1)
      reset()
    }
  }

  const check = () => {
    if (!answer.trim()) return setMsg('Write your German sentence first. Not sure? Write what you can, then check.')
    setChecked(true)
    setMsg('')
  }

  const runAi = async () => {
    setAiBusy(true)
    setAiErr('')
    try {
      setAi(await askAi({ en: s.en, model: s.de, answer, level: item.lesson.level }))
    } catch (e) {
      setAiErr((e as Error).message)
    }
    setAiBusy(false)
  }

  const saveEdit = async () => {
    if (!draft || !onEditSentence) return
    const err = await onEditSentence(item, draft)
    if (err) return setMsg(`Not saved: ${err}`)
    setEdited({ ...edited, [idx]: draft })
    setEditing(false)
  }

  return (
    <section className="card trainer">
      <div className="trainer-top">
        <span className="muted small">{item.lesson.id} · {idx + 1} / {items.length}</span>
        <progress max={items.length} value={idx} />
      </div>

      <p className="muted small">Write this in German:</p>
      <p className="prompt-en">{s.en}</p>

      <textarea
        ref={box}
        className="answer-box"
        lang="de"
        rows={3}
        spellCheck={false}
        autoCorrect="off"
        placeholder="Auf Deutsch …"
        value={answer}
        readOnly={checked}
        onChange={(e) => setAnswer(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!checked) check() } }}
        autoFocus
      />
      {!checked && <UmlautBar target={box} onInsert={setAnswer} />}

      {!checked ? (
        <div className="toolbar">
          <button className="btn primary" onClick={check}>Check</button>
          <button className="btn ghost small" onClick={() => { setAnswer(''); setChecked(true) }}>I don't know, show me</button>
        </div>
      ) : (
        <div className="result">
          {diff?.exact ? (
            <p className="ok-line">✅ Exactly like the book.</p>
          ) : (
            <>
              <p className="muted small">Book answer (<span className="part missing">underlined</span> = missing in yours):</p>
              <p className="model-de"><Parts parts={diff!.model} /></p>
              {answer.trim() && <>
                <p className="muted small">Yours (<span className="part extra">struck</span> = not in the book answer):</p>
                <p><Parts parts={diff!.mine} /></p>
              </>}
              {diff?.caseOnly && <p className="muted small">Only capital letters differ. Remember: all German nouns start with a capital letter.</p>}
              <p className="muted small">German often allows another word order. If yours means the same and is correct, mark it right, or ask the AI.</p>
            </>
          )}

          {ai && (
            <div className={`ai-box ${ai.correct ? 'ok' : 'warn'}`}>
              <strong>{ai.correct ? '🤖 Correct German.' : '🤖 Not quite.'}</strong>
              {ai.corrected && !ai.correct && <p className="model-de">→ {ai.corrected}</p>}
              <p>{ai.explanation}</p>
            </div>
          )}
          {aiErr && <p className="error">{aiErr}</p>}

          <div className="toolbar">
            <button className="btn primary" onClick={() => mark(true)}>✓ I was right</button>
            <button className="btn" onClick={() => mark(false)}>✗ I was wrong</button>
            {answer.trim() && !diff?.exact && !ai && (
              <button className="btn ghost small" disabled={aiBusy} onClick={runAi}>{aiBusy ? 'Asking…' : '🤖 Ask AI'}</button>
            )}
            <button className="btn ghost small" onClick={() => { setChecked(false); setAi(null) }}>Try again</button>
          </div>
        </div>
      )}

      {msg && <p className="muted small">{msg}</p>}

      {onEditSentence && (
        editing && draft ? (
          <div className="editor">
            <label className="field"><span>English</span><textarea rows={2} value={draft.en} onChange={(e) => setDraft({ ...draft, en: e.target.value })} /></label>
            <label className="field"><span>German (correct answer)</span><textarea lang="de" rows={2} value={draft.de} onChange={(e) => setDraft({ ...draft, de: e.target.value })} /></label>
            <div className="toolbar">
              <button className="btn small primary" onClick={saveEdit}>💾 Save</button>
              <button className="btn small" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className="btn ghost small edit-link" onClick={() => { setDraft({ ...s }); setEditing(true) }}>✏️ Edit this sentence</button>
        )
      )}

      <div className="toolbar">
        <button className="btn ghost small" onClick={() => onDone(results)}>Stop here</button>
        {idx + 1 < items.length && <button className="btn ghost small" onClick={() => { setIdx(idx + 1); reset() }}>Skip →</button>}
      </div>
    </section>
  )
}
