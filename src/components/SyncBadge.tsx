// A small label that says whether my changes have reached the database.
import { useData } from '../lib/data'

export function SyncBadge() {
  const { status, pending } = useData()
  const text = {
    synced: 'Synced ✓',
    syncing: 'Syncing…',
    offline: pending ? `Offline · ${pending} change${pending > 1 ? 's' : ''} will sync` : 'Offline',
    error: 'Sync problem · will retry',
  }[status]
  return <span className={`sync-badge ${status}`}>{text}</span>
}
