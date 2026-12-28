// Inside an open project step: what to learn first and where the step fits, so I understand
// what I'm doing and why, not just what to type.
// - "Learn first": each topic named in the step's "**Learn first:**" line, with its "What it is" and
//   "Why it matters" text, its self-check question, and a link to the full topic.
// - "Where this fits": the box of the workflow map that this step builds (if the project has a map).
import { Link } from 'react-router'
import type { Topic, Track } from '../lib/content'
import type { MapNode } from '../lib/library'
import { Markdown } from './Markdown'

// The part of a topic before "## Hands-on" (What it is + Why it matters).
function explanation(body: string) {
  return body.split(/^## Hands-on/m)[0].trim()
}

export function learnFirstTopics(stepBody: string, tracks: Track[]): Topic[] {
  const line = stepBody.match(/\*\*Learn first:\*\*\s*(.+)/)?.[1]?.toLowerCase()
  if (!line) return []
  const all = tracks.flatMap((t) => t.topics)
  // Longest titles first, so "Total cost, not unit price" wins over a shorter title inside it.
  const found: Topic[] = []
  let rest = line
  for (const t of [...all].sort((a, b) => b.title.length - a.title.length)) {
    const name = t.title.toLowerCase()
    if (rest.includes(name)) {
      found.push(t)
      rest = rest.replace(name, '')
    }
  }
  return found.sort((a, b) => line.indexOf(a.title.toLowerCase()) - line.indexOf(b.title.toLowerCase()))
}

export function StepLearning({ topics, node, progress }: { topics: Topic[]; node?: MapNode; progress: Record<string, boolean> }) {
  if (!topics.length && !node) return null
  return (
    <div className="step-learning">
      {node && (
        <div className="fits">
          <h3>🗺 Where this fits</h3>
          <p>
            This step builds <strong>{node.title}</strong>: {node.sub.replace(/[.?!]?$/, '.')}
            {node.weeks.length > 0 && <span className="muted"> Week {node.weeks.join(', ')}.</span>}
          </p>
          {node.note && <p className="muted small">{node.note}</p>}
        </div>
      )}
      {topics.map((t) => (
        <details key={t.id} className="learn-first" open={!progress[t.id]}>
          <summary>
            📘 Learn first: <strong>{t.title}</strong>
            <span className="muted small"> · {progress[t.id] ? '✅ learned' : `about ${t.minutes} min`}</span>
          </summary>
          <Markdown text={explanation(t.body)} />
          {t.check && <p className="check-q"><strong>Check yourself:</strong> {t.check}</p>}
          <Link className="btn ghost small" to={`/learn/topic/${t.slug}`}>Open the full topic (links, answer, notes) →</Link>
        </details>
      ))}
    </div>
  )
}
