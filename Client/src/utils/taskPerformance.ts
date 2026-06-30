import type { TaskWithDetails } from '../types/timeline'

/** Task counts toward a user if they created it or are assigned to it. */
export const taskBelongsToUser = (task: TaskWithDetails, userId: string): boolean =>
  task.agent_id === userId || task.task_metadata?.assigned_to === userId
