// Server function: checks one German sentence with Google Gemini.
// The Gemini key stays on Vercel (environment variable GEMINI_API_KEY), never in the app or the repo.
// Only a logged-in Level Up user can call it: the Supabase login token is checked first.
type Body = { en?: string; model?: string; answer?: string; level?: string; task?: string }

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

export async function POST(request: Request): Promise<Response> {
  const key = process.env.GEMINI_API_KEY
  const supaUrl = process.env.VITE_SUPABASE_URL
  const supaKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!key) return json(503, { error: 'The AI check is not set up yet: add GEMINI_API_KEY in Vercel (see the setup steps).' })
  if (!supaUrl || !supaKey) return json(500, { error: 'Server settings are missing.' })

  // 1. Only my own logged-in account may use the key.
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const who = await fetch(`${supaUrl}/auth/v1/user`, { headers: { apikey: supaKey, Authorization: `Bearer ${token}` } })
  if (!token || !who.ok) return json(401, { error: 'Please log in again.' })

  const b = (await request.json().catch(() => ({}))) as Body
  const answer = String(b.answer ?? '').slice(0, 1000)
  if (!answer.trim()) return json(400, { error: 'Write a German sentence first.' })

  const prompt = b.task
    ? `You are a friendly German teacher for a learner at level ${b.level ?? 'A2'} (CEFR).
Task: ${String(b.task).slice(0, 400)}
The learner wrote: "${answer}"
Is it correct, natural German that fits the task? If not, give the corrected sentence (change as little as possible).
Explain in simple English in at most 3 short sentences: what was wrong (article, case, verb form, word order, spelling or word choice) and the rule.`
    : `You are a friendly German teacher for a learner at level ${b.level ?? 'A2'} (CEFR).
English sentence: "${String(b.en ?? '').slice(0, 600)}"
Book translation: "${String(b.model ?? '').slice(0, 600)}"
The learner wrote: "${answer}"
Decide whether the learner's sentence is correct German with the same meaning. Another correct word order or another correct word also counts as correct; small typos do not.
If it is not correct, give the corrected version of the LEARNER's sentence (change as little as possible).
Explain in simple English in at most 3 short sentences: what was wrong (article, case, verb form, word order, spelling or word choice) and the rule. If it is correct but different from the book, say why both work.`

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: { correct: { type: 'BOOLEAN' }, corrected: { type: 'STRING' }, explanation: { type: 'STRING' } },
          required: ['correct', 'corrected', 'explanation'],
        },
      },
    }),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) return json(502, { error: `Gemini: ${data?.error?.message ?? r.status}` })
  try {
    const out = JSON.parse(data.candidates[0].content.parts[0].text)
    return json(200, { correct: Boolean(out.correct), corrected: String(out.corrected ?? ''), explanation: String(out.explanation ?? '') })
  } catch {
    return json(502, { error: 'The AI gave no usable answer. Try again.' })
  }
}
