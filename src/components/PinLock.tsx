// A number PIN in front of the app, on every device.
// - First time on a device: I choose a 4–6 digit PIN (typed twice).
// - Then: the app asks for it whenever it opens, and again after 2 minutes in the background.
// - Only a salted hash of the PIN is kept on this device (PBKDF2), never the PIN itself.
// - 5 wrong tries: wait 30 seconds. 10 wrong tries, or "Forgot PIN": logged out, PIN removed,
//   and I log in again with my email/username and password (the real account protection).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

const AWAY_MS = 2 * 60 * 1000
const key = (uid: string) => `level-up-pin:${uid}`
type Saved = { salt: string; hash: string; fails?: number; until?: number }

const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)))
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function hashPin(pin: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 150_000 }, base, 256)
  return toB64(bits)
}

function readSaved(uid: string): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(key(uid)) ?? 'null') as Saved | null
  } catch {
    return null
  }
}

export function PinLock({ userId, children }: { userId: string; children: ReactNode }) {
  const [saved, setSaved] = useState<Saved | null>(() => readSaved(userId))
  const [locked, setLocked] = useState(true)
  const hiddenAt = useRef<number | null>(null)

  // Lock again after 2 minutes in the background.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > AWAY_MS) setLocked(true)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const store = useCallback(
    (s: Saved | null) => {
      if (s) localStorage.setItem(key(userId), JSON.stringify(s))
      else localStorage.removeItem(key(userId))
      setSaved(s)
    },
    [userId],
  )

  const forget = useCallback(async () => {
    store(null)
    await supabase.auth.signOut()
  }, [store])

  if (!saved) return <PinScreen mode="set" onDone={async (pin) => {
    const salt = crypto.getRandomValues(new Uint8Array(16))
    store({ salt: toB64(salt), hash: await hashPin(pin, salt) })
    setLocked(false)
    return ''
  }} onForgot={forget} />

  if (locked) return <PinScreen mode="enter" until={saved.until} onDone={async (pin) => {
    if (saved.until && Date.now() < saved.until) return 'Please wait a moment.'
    const ok = (await hashPin(pin, fromB64(saved.salt))) === saved.hash
    if (ok) {
      store({ salt: saved.salt, hash: saved.hash })
      setLocked(false)
      return ''
    }
    const fails = (saved.fails ?? 0) + 1
    if (fails >= 10) {
      await forget()
      return ''
    }
    store({ ...saved, fails, until: fails % 5 === 0 ? Date.now() + 30_000 : undefined })
    return fails >= 5 ? `Wrong PIN. ${10 - fails} tries left before you must log in again.` : 'Wrong PIN.'
  }} onForgot={forget} />

  return <>{children}</>
}

function PinScreen({ mode, until, onDone, onForgot }: {
  mode: 'set' | 'enter'
  until?: number
  onDone: (pin: string) => Promise<string>
  onForgot: () => void
}) {
  const [pin, setPin] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [, tick] = useState(0)
  const wait = until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0
  useEffect(() => {
    if (!wait) return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [wait])

  const title = mode === 'enter' ? 'Enter your PIN' : first === null ? 'Choose a PIN (4–6 digits)' : 'Type the same PIN again'

  const submit = async (value = pin) => {
    if (busy || wait) return
    if (value.length < 4) return setMsg('Use 4 to 6 digits.')
    if (mode === 'set' && first === null) {
      setFirst(value)
      setPin('')
      return setMsg('')
    }
    if (mode === 'set' && first !== value) {
      setFirst(null)
      setPin('')
      return setMsg('The two PINs were different. Start again.')
    }
    setBusy(true)
    const err = await onDone(value)
    setBusy(false)
    setPin('')
    setMsg(err)
  }

  const press = (d: string) => {
    if (pin.length >= 6) return
    const next = pin + d
    setPin(next)
    setMsg('')
    if (mode === 'enter' && next.length === 6) submit(next)
  }

  return (
    <main className="login">
      <form className="card login-card pin-card" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <h1>Level Up</h1>
        <p className="muted">{title}</p>
        <input
          className="pin-input"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          aria-label={title}
          autoFocus
          maxLength={6}
          value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setMsg('') }}
        />
        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button type="button" key={d} className="btn" onClick={() => press(d)}>{d}</button>
          ))}
          <button type="button" className="btn ghost" aria-label="Delete last digit" onClick={() => setPin((p) => p.slice(0, -1))}>⌫</button>
          <button type="button" className="btn" onClick={() => press('0')}>0</button>
          <button type="submit" className="btn primary" disabled={busy || !!wait} aria-label="OK">{busy ? '…' : 'OK'}</button>
        </div>
        {wait > 0 && <p className="error">Too many wrong tries. Wait {wait} s.</p>}
        {msg && <p className="error">{msg}</p>}
        <button type="button" className="btn ghost small" onClick={onForgot}>
          {mode === 'enter' ? 'Forgot PIN? Log in with password' : 'Log out'}
        </button>
      </form>
    </main>
  )
}
