import { useRef, useState } from 'react'
import type { MapNode } from '../lib/library'

/**
 * Clickable workflow map of QuoteDesk.
 * isDone: tells the map if a project step (for example "qd-1-1") is done.
 * stepHref: optional address of a step in the project page.
 * nodes: the boxes and their steps; they come from my private database, not from this file.
 */
type Props = { nodes: MapNode[]; isDone: (stepId: string) => boolean; stepHref?: (stepId: string) => string }
type Kind = 'ai' | 'code' | 'human' | 'check'

const COLOR: Record<Kind, { fill: string; line: string; sub: string }> = {
  ai: { fill: '#07503f', line: '#3fa684', sub: '#7fd9b8' },
  code: { fill: '#41413e', line: '#85857f', sub: '#c4c4bd' },
  human: { fill: '#712b13', line: '#d0714c', sub: '#f3b295' },
  check: { fill: '#161616', line: '#7c7c76', sub: '#c4c4bd' },
}
const LEGEND: [Kind, string][] = [['ai', 'AI step'], ['code', 'Data or normal code'], ['human', 'Human decides'], ['check', 'Test']]

// Position of each box: x, y, width. The height is always 62.
const H = 62
const BOX: Record<string, [number, number, number]> = {
  problem: [24, 48, 200], plan: [256, 48, 200],
  data: [24, 182, 200], db: [24, 280, 200], rules: [256, 280, 200],
  in: [64, 412, 220], read: [64, 506, 220], check: [64, 600, 220], compare: [64, 694, 220],
  agent: [64, 788, 220], approve: [64, 882, 220], erp: [64, 976, 220],
  c1: [24, 1106, 200], c2: [256, 1106, 200], c3: [24, 1184, 432],
  show1: [24, 1314, 200], show2: [256, 1314, 200],
  explain: [24, 1392, 432],
}
const GROUPS: [string, number, number][] = [
  ['Understand first', 8, 118], ['Prepared once', 142, 220], ['Runs for every quotation', 374, 684],
  ['Tests while you build', 1070, 192], ['Show it to employers', 1278, 192],
]
const ARROWS = [
  'M224 79 H252', // problem to plan
  'M124 244 V276', // data to database
  'M174 474 V502', 'M174 568 V596', 'M174 662 V690', 'M174 756 V784', 'M174 850 V878', 'M174 944 V972',
  'M124 342 V366 H326 V725 H288', // database to compare
  'M326 725 V810 H288', // database to agent
  'M356 342 V828 H288', // rules to agent
  'M64 631 H36 V537 H60', // retry
]

export default function QuoteDeskMap({ nodes, isDone, stepHref }: Props) {
  const NODES = nodes.filter((n) => BOX[n.id])
  const all = NODES.flatMap((n) => n.steps)
  const next = all.filter((s) => !isDone(s.id)).sort((a, b) => order(a.n) - order(b.n))[0]
  const nextNode = NODES.find((n) => n.steps.some((s) => s.id === next?.id))
  const [picked, setPicked] = useState<string | null>(null)
  const panel = useRef<HTMLElement>(null)
  const pick = (id: string) => {
    setPicked(id)
    // On a phone the details are below the map, so go there.
    if (window.innerWidth < 1100) panel.current?.scrollIntoView({ block: 'start' })
  }
  const node = NODES.find((n) => n.id === picked) ?? nextNode ?? NODES[0]
  const doneCount = all.filter((s) => isDone(s.id)).length

  return (
    <section className="qdm">
      <style>{CSS}</style>
      <div className="qdm-map">
        <p className="qdm-top">{doneCount} of {all.length} steps done. Tap a box.</p>
        <svg viewBox="0 0 480 1478" role="group" aria-label="QuoteDesk workflow">
          <defs>
            <marker id="qdm-a" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" orient="auto">
              <path d="M1 1 L6 4 L1 7" fill="none" stroke="#a5a59e" strokeWidth="1.4" />
            </marker>
          </defs>
          {GROUPS.map(([title, y, h]) => (
            <g key={title}>
              <rect x="8" y={y} width="464" height={h} rx="14" fill="none" stroke="#4b4b47" strokeDasharray="6 5" />
              <text x="24" y={y + 26} className="qdm-g">{title}</text>
            </g>
          ))}
          {ARROWS.map((d) => <path key={d} d={d} fill="none" stroke="#a5a59e" strokeWidth="1.5" markerEnd="url(#qdm-a)" />)}
          <text x="16" y="588" className="qdm-s" fill="#c4c4bd" transform="rotate(-90 26 584)">retry</text>
          {NODES.map((n) => {
            const [x, y, w] = BOX[n.id]
            const c = COLOR[n.kind]
            const done = n.steps.filter((s) => isDone(s.id)).length
            const total = n.steps.length
            const label = `${n.title}. ${n.sub}. ${done} of ${total} steps done`
            return (
              <g key={n.id} role="button" tabIndex={0} aria-label={label} aria-pressed={node.id === n.id} className="qdm-n"
                onClick={() => pick(n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(n.id) } }}>
                <rect x={x} y={y} width={w} height={H} rx="9" fill={c.fill}
                  stroke={node.id === n.id ? '#ffffff' : c.line} strokeWidth={node.id === n.id ? 2.5 : 1}
                  strokeDasharray={n.kind === 'check' && node.id !== n.id ? '5 4' : undefined} />
                <text x={x + w / 2} y={y + 24} textAnchor="middle" className="qdm-t">{n.title}</text>
                <text x={x + w / 2} y={y + 42} textAnchor="middle" className="qdm-s" fill={c.sub}>{n.sub}</text>
                {total > 0 && <>
                  <rect x={x + 14} y={y + 51} width={w - 28} height="4" rx="2" fill="#ffffff" opacity="0.18" />
                  <rect x={x + 14} y={y + 51} width={((w - 28) * done) / total} height="4" rx="2" fill="#ffffff" />
                </>}
                {n.id === nextNode?.id && <g>
                  <rect x={x + w - 46} y={y - 10} width="52" height="20" rx="10" fill="#f4c95d" />
                  <text x={x + w - 20} y={y + 4} textAnchor="middle" className="qdm-x">NEXT</text>
                </g>}
              </g>
            )
          })}
        </svg>
        <div className="qdm-l">{LEGEND.map(([k, t]) => (
          <span key={k}><i style={{ background: COLOR[k].fill, border: `1px ${k === 'check' ? 'dashed' : 'solid'} ${COLOR[k].line}` }} />{t}</span>
        ))}</div>
      </div>
      <aside ref={panel} className="qdm-p" aria-live="polite">
        <button className="qdm-b" onClick={() => panel.current?.parentElement?.scrollIntoView({ block: 'start' })}>Back to map</button>
        <h2>{node.title}</h2>
        <p className="qdm-m">{node.sub}{node.weeks.length > 0 && `${/[.?!]$/.test(node.sub) ? '' : '.'} Week ${node.weeks.join(', ')}`}</p>
        {node.note && <p>{node.note}</p>}
        {node.learn.length > 0 && <><h3>What you learn</h3>
          <ul>{node.learn.map((l) => <li key={l.name}><b>{l.name}:</b> {l.what}</li>)}</ul></>}
        {node.steps.length > 0 && <><h3>What you do</h3>
          <ol>{node.steps.map((s) => (
            <li key={s.id} className={isDone(s.id) ? 'is-done' : s.id === next?.id ? 'is-next' : ''}>
              <span>{isDone(s.id) ? '✓' : s.n}</span>
              {stepHref ? <a href={stepHref(s.id)}>{s.title}</a> : <div>{s.title}</div>}
            </li>
          ))}</ol></>}
      </aside>
    </section>
  )
}

function order(n: string) {
  const [week, day] = n.split('.').map(Number)
  return week * 10 + day
}

const CSS = `
.qdm{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:#161616;color:#f3f3ee;border-radius:16px;padding:14px;font-family:system-ui,sans-serif;line-height:1.5}
@media(min-width:1100px){.qdm{grid-template-columns:minmax(0,480px) minmax(0,1fr);padding:20px;gap:28px}.qdm-p{position:sticky;top:20px;align-self:start}}
.qdm-map{max-width:520px;width:100%;margin:0 auto}.qdm svg{display:block;width:100%;height:auto}
.qdm-top,.qdm-m{color:#c4c4bd;margin:0 0 10px;font-size:15px}
.qdm-g{font-size:14px;font-weight:600;fill:#f3f3ee}.qdm-t{font-size:15px;font-weight:600;fill:#fff}.qdm-s{font-size:13px}.qdm-x{font-size:11px;font-weight:700;fill:#2b2100}
.qdm-n{cursor:pointer;outline:none}.qdm-n:focus-visible>rect:first-child{stroke:#f4c95d;stroke-width:3}
.qdm-l{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:#c4c4bd;margin-top:10px}.qdm-l i{display:inline-block;width:13px;height:13px;border-radius:3px;margin-right:6px;vertical-align:-2px}
.qdm-b{font:inherit;font-size:14px;background:none;border:1px solid #6d6d67;border-radius:8px;color:#f3f3ee;padding:6px 12px;margin-bottom:10px;cursor:pointer}
@media(min-width:1100px){.qdm-b{display:none}}
.qdm-p{background:#21211f;border-radius:12px;padding:16px}.qdm-p h2{font-size:20px;margin:0;color:#fff}.qdm-p h3{font-size:15px;margin:16px 0 6px;color:#fff}
.qdm-p ul{margin:0;padding-left:18px}.qdm-p li{margin-bottom:8px}.qdm-p ol{list-style:none;margin:0;padding:0}
.qdm-p ol li{display:grid;grid-template-columns:44px 1fr;gap:8px;padding:9px;border-radius:8px;margin:0}.qdm-p ol li>span{color:#c4c4bd;font-variant-numeric:tabular-nums}
.qdm-p a{color:inherit;text-decoration:underline;text-underline-offset:3px}.qdm-p .is-next{background:#3a3218}.qdm-p .is-next>span{color:#f4c95d;font-weight:700}.qdm-p .is-done{color:#a9a9a2}.qdm-p .is-done>span{color:#7fd9b8}
`
