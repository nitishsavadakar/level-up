// Login with email and password. There is no sign-up form: my one account is created in Supabase.
import { useState, type FormEvent } from 'react'
import { supabase, isConfigured } from '../lib/supabase'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError(navigator.onLine ? error.message : 'You are offline. Log in once while online.')
    setBusy(false)
  }

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        <h1>Learning Hub</h1>
        <p className="muted">Log in to see your progress on every device.</p>
        {!isConfigured && (
          <p className="error">Supabase is not connected yet: add the keys to .env.local (see README).</p>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </main>
  )
}
