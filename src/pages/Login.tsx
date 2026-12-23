// Login with email (or a short username) and password. There is no sign-up form: my one account is created in Supabase.
// After the first login on a device, the email is remembered there, so the part before @ (or nothing) is enough.
import { useState, type FormEvent } from 'react'
import { supabase, isConfigured } from '../lib/supabase'

const SAVED_KEY = 'level-up-login'

function savedEmail(): string {
  try {
    return localStorage.getItem(SAVED_KEY) ?? ''
  } catch {
    return ''
  }
}

export function Login() {
  const remembered = savedEmail()
  const [email, setEmail] = useState(remembered ? remembered.split('@')[0] : '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const typed = email.trim()
    // Full email → use it. Short name (or empty) → the email remembered on this device, if it matches.
    const login = typed.includes('@')
      ? typed
      : remembered && (!typed || typed.toLowerCase() === remembered.split('@')[0].toLowerCase())
        ? remembered
        : ''
    if (!login) {
      setBusy(false)
      return setError('Type your full email once on this device; after that the short username is enough.')
    }
    const { error } = await supabase.auth.signInWithPassword({ email: login, password })
    if (error) setError(navigator.onLine ? error.message : 'You are offline. Log in once while online.')
    else localStorage.setItem(SAVED_KEY, login)
    setBusy(false)
  }

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        <h1>Level Up</h1>
        <p className="muted">Log in to see your progress on every device.</p>
        {!isConfigured && (
          <p className="error">Supabase is not connected yet: add the keys to .env.local (see README).</p>
        )}
        <label>
          Email or username
          <input
            type="text"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={remembered ? 'Username (or leave empty)' : 'Your email'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </main>
  )
}
