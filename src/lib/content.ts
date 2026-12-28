// Reads the Markdown files in /content and turns them into tracks, topics and projects.
// Vite bundles the files into the app at build time. Anything personal is NOT kept here:
// it lives in the private Supabase table content_items and is merged in by library.tsx.
import { parse as parseYaml } from 'yaml'

export type Resource = { title: string; url: string }

// Optional step-by-step lesson content (story, steps with a key takeaway, quiz, interview tip).
export type LessonStep = { title: string; body: string; takeaway?: string }
export type QuizQuestion = { q: string; options: string[]; answer: number; why: string }

export type Topic = {
  id: string          // progress/notes key, e.g. "topic:a1-python-env"
  slug: string
  track: string
  order: number
  title: string
  minutes: number
  resources: Resource[]
  check?: string
  answer?: string
  body: string        // Markdown: What it is / Why it matters / Hands-on
  story?: string      // a short real-life situation that opens the lesson
  steps?: LessonStep[]
  quiz?: QuizQuestion[]
  tip?: string        // interview tip
}

export type Track = { id: string; title: string; description: string; sort: number; topics: Topic[] }

export type Step = { id: string; title: string; body: string }

export type Project = {
  slug: string
  order: number
  title: string
  summary: string
  intro: string
  steps: Step[]
}

// Split "---\nyaml\n---\nbody" into its two parts.
function splitFrontmatter(raw: string): { data: Record<string, unknown>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return { data: {}, body: raw }
  return { data: (parseYaml(match[1]) ?? {}) as Record<string, unknown>, body: match[2].trim() }
}

const topicFiles = import.meta.glob('/content/tracks/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const projectFiles = import.meta.glob('/content/projects/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const trackList = import.meta.glob('/content/tracks.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

function loadTopics(): Topic[] {
  return Object.entries(topicFiles).map(([path, raw]) => {
    const { data, body } = splitFrontmatter(raw)
    const slug = String(data.id ?? path.split('/').pop()!.replace(/\.md$/, ''))
    return {
      id: `topic:${slug}`,
      slug,
      track: String(data.track ?? path.split('/').at(-2)),
      order: Number(data.order ?? 999),
      title: String(data.title ?? slug),
      minutes: Number(data.minutes ?? 60),
      resources: (data.resources as Resource[] | undefined) ?? [],
      check: data.check as string | undefined,
      answer: data.answer as string | undefined,
      story: data.story as string | undefined,
      steps: data.steps as LessonStep[] | undefined,
      quiz: data.quiz as QuizQuestion[] | undefined,
      tip: data.tip as string | undefined,
      body,
    }
  })
}

// A project file: frontmatter + intro text, then one "## Step title {#id}" section per step.
function loadProject(path: string, raw: string): Project {
  const { data, body } = splitFrontmatter(raw)
  const slug = String(data.id ?? path.split('/').pop()!.replace(/\.md$/, ''))
  const [intro, ...sections] = body.split(/^## /m)
  const steps = sections.map((section, i) => {
    const newline = section.indexOf('\n')
    const heading = (newline === -1 ? section : section.slice(0, newline)).trim()
    const idMatch = heading.match(/\{#([\w-]+)\}\s*$/)
    return {
      id: `step:${slug}:${idMatch ? idMatch[1] : `s${i + 1}`}`,
      title: heading.replace(/\{#[\w-]+\}\s*$/, '').trim(),
      body: newline === -1 ? '' : section.slice(newline + 1).trim(),
    }
  })
  return {
    slug,
    order: Number(data.order ?? 999),
    title: String(data.title ?? slug),
    summary: String(data.summary ?? ''),
    intro: intro.trim(),
    steps,
  }
}

export const bundledTopics = loadTopics()

const trackMeta = (parseYaml(Object.values(trackList)[0] ?? '[]') ?? []) as { id: string; title: string; description?: string }[]

// Track list without topics; library.tsx adds the topics (bundled + my private ones from Supabase).
export const bundledTracks: Omit<Track, 'topics'>[] = trackMeta.map((t, i) => ({
  id: t.id,
  title: t.title,
  description: t.description ?? '',
  sort: 10 + i,
}))

export const bundledProjects: Project[] = Object.entries(projectFiles)
  .map(([path, raw]) => loadProject(path, raw))
  .sort((a, b) => a.order - b.order)
