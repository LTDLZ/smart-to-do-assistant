/** Values shared by the API, the CSV loader and the database layer. */

export const TASK_STATUSES = ['Pending', 'In Progress', 'Completed'];
export const DEFAULT_STATUS = 'Pending';

export const IMPORTANCE_MIN = 1;
export const IMPORTANCE_MAX = 5;
export const DEFAULT_IMPORTANCE = 3;

export const TASKS_TABLE = 'tasks';
export const TASK_STEPS_TABLE = 'task_steps';

/** How many steps an AI breakdown must contain. */
export const MIN_BREAKDOWN_STEPS = 3;
export const MAX_BREAKDOWN_STEPS = 5;

/**
 * Urgency buckets, most urgent first. `maxDays` is the largest number of days
 * until the due date that still lands in the bucket.
 */
export const URGENCY_BUCKETS = [
  { maxDays: 0, urgency: 5 },
  { maxDays: 2, urgency: 4 },
  { maxDays: 5, urgency: 3 },
  { maxDays: 10, urgency: 2 },
];

/** Urgency for a task with no due date, or one far in the future. */
export const URGENCY_LOWEST = 1;
