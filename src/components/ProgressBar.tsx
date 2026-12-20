// A thin bar that fills up to the given percentage.
export function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  return (
    <div className="progress">
      <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="progress-label">{label ?? `${percent}%`}</span>
    </div>
  )
}
