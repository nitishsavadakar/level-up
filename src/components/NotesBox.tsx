// A notes field that saves itself while I type (on the device at once, to the database after a pause).
import { useData } from '../lib/data'

export function NotesBox({ itemId, rows = 5 }: { itemId: string; rows?: number }) {
  const { notes, saveNote } = useData()
  return (
    <textarea
      className="notes"
      rows={rows}
      placeholder="My notes (save automatically)"
      value={notes[itemId] ?? ''}
      onChange={(e) => saveNote(itemId, e.target.value)}
    />
  )
}
