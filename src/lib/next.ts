// Works out "what's next": the first topic not done, and the first project step not done.
import { projects, tracks, type Project, type Step, type Topic, type Track } from './content'

export function currentTopic(progress: Record<string, boolean>): { track: Track; topic: Topic } | null {
  for (const track of tracks) {
    const topic = track.topics.find((t) => !progress[t.id])
    if (topic) return { track, topic }
  }
  return null
}

export function nextStep(progress: Record<string, boolean>): { project: Project; step: Step; index: number } | null {
  for (const project of projects) {
    const index = project.steps.findIndex((s) => !progress[s.id])
    if (index !== -1) return { project, step: project.steps[index], index }
  }
  return null
}
