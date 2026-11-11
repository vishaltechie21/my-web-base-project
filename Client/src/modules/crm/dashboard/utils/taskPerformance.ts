import type { TaskWithDetails } from '@shared/types/activities'

/** Task counts toward a user if they created it or are assigned to it. */
export const taskBelongsToUser = (task: TaskWithDetails, userId: string): boolean =>
  task.agent_id === userId || task.task_metadata?.assigned_to === userId
