// Works out "what's next": the first topic not done, and the first project step not done.
import type { Project, Step, Topic, Track } from './content'

export function currentTopic(tracks: Track[], progress: Record<string, boolean>): { track: Track; topic: Topic } | null {
  for (const track of tracks) {
    const topic = track.topics.find((t) => !progress[t.id])
    if (topic) return { track, topic }
  }
  return null
}

export function nextStep(projects: Project[], progress: Record<string, boolean>): { project: Project; step: Step; index: number } | null {
  for (const project of projects) {
    const index = project.steps.findIndex((s) => !progress[s.id])
    if (index !== -1) return { project, step: project.steps[index], index }
  }
  return null
}
