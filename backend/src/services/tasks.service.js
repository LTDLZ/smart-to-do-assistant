import db from '../../database/db.js';
import * as taskRepository from '../../database/taskRepository.js';
import {
  DEFAULT_IMPORTANCE,
  DEFAULT_STATUS,
  IMPORTANCE_MAX,
  IMPORTANCE_MIN,
  TASK_STATUSES,
  TASKS_TABLE,
  TASK_STEPS_TABLE,
  URGENCY_BUCKETS,
  URGENCY_LOWEST,
} from '../utils/constants.js';
import { httpError } from '../utils/errors.js';
import { withWriteLock } from '../utils/mutex.js';
import { isIsoDate, parseInteger } from '../utils/validation.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const PATCHABLE_FIELDS = [
  'title',
  'description',
  'due_date',
  'duration',
  'importance',
  'status',
];

const INSERT_SQL = `
  INSERT INTO ${TASKS_TABLE} (task_id, title, description, due_date, duration, importance, status)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, (error) => (error ? reject(error) : resolve()));
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
  });
}

async function withTransaction(work) {
  await run('BEGIN');
  try {
    await work();
    await run('COMMIT');
  } catch (error) {
    await run('ROLLBACK');
    throw error;
  }
}

async function insertMany(rows) {
  const statement = db.prepare(INSERT_SQL);
  try {
    for (const row of rows) {
      await new Promise((resolve, reject) => {
        statement.run(
          [
            row.task_id,
            row.title,
            row.description,
            row.due_date,
            row.duration,
            row.importance,
            row.status,
          ],
          (error) => (error ? reject(error) : resolve()),
        );
      });
    }
  } finally {
    await new Promise((resolve) => statement.finalize(() => resolve()));
  }
}

/** Local midnight, so "today" is the server's calendar day rather than UTC. */
function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Urgency from 1 (not urgent) to 5 (overdue or due today), derived from the
 * due date.
 */
export function urgencyFor(dueDate, today = startOfToday()) {
  if (!dueDate) return URGENCY_LOWEST;

  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return URGENCY_LOWEST;

  const days = Math.round((due - today) / DAY_MS);
  const bucket = URGENCY_BUCKETS.find((entry) => days <= entry.maxDays);
  return bucket ? bucket.urgency : URGENCY_LOWEST;
}

function compareTasks(a, b) {
  if (b.urgency !== a.urgency) return b.urgency - a.urgency;

  if (a.due_date !== b.due_date) {
    if (a.due_date === null) return 1;
    if (b.due_date === null) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  }

  if (b.importance !== a.importance) return b.importance - a.importance;
  return a.task_id - b.task_id;
}

function withUrgency(row) {
  return { ...row, urgency: urgencyFor(row.due_date) };
}

/** Validate and normalise a full task payload (used by create and PUT). */
function normalizeTask(input) {
  if (input === null || typeof input !== 'object') {
    throw httpError(400, 'Request body must be a JSON object');
  }

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) throw httpError(400, '"title" is required');

  const importanceRaw = input.importance ?? DEFAULT_IMPORTANCE;
  const importance = parseInteger(importanceRaw);
  if (!Number.isInteger(importance) || importance < IMPORTANCE_MIN || importance > IMPORTANCE_MAX) {
    throw httpError(400, `"importance" must be an integer between ${IMPORTANCE_MIN} and ${IMPORTANCE_MAX}`);
  }

  const duration = input.duration === undefined || input.duration === null
    ? null
    : parseInteger(input.duration);
  if (duration !== null && !Number.isInteger(duration)) {
    throw httpError(400, '"duration" must be an integer');
  }

  const status = input.status === undefined || input.status === null
    ? DEFAULT_STATUS
    : String(input.status);
  if (!TASK_STATUSES.includes(status)) {
    throw httpError(400, `"status" must be one of ${TASK_STATUSES.join(', ')}`);
  }

  const dueDate = input.due_date === undefined || input.due_date === null
    ? null
    : String(input.due_date);
  if (dueDate !== null && !isIsoDate(dueDate)) {
    throw httpError(400, '"due_date" must be YYYY-MM-DD');
  }

  return {
    title,
    description: input.description ?? null,
    due_date: dueDate,
    duration,
    importance,
    status,
  };
}

/**
 * Tasks for one status, most urgent first. `status` defaults to `'all'`, which
 * returns every task. Urgency is computed from `due_date` on each request, so it
 * changes as tasks come due.
 */
export async function listTasks({ status = 'all' } = {}) {
  const today = startOfToday();
  const rows = await taskRepository.getAllTasks();

  return rows
    .filter((row) => status === 'all' || row.status === status)
    .map((row) => ({ ...row, urgency: urgencyFor(row.due_date, today) }))
    .sort(compareTasks);
}

export async function getTaskById(taskId) {
  const row = await taskRepository.getTaskById(taskId);
  return row ? withUrgency(row) : null;
}

export function createTask(input) {
  const task = normalizeTask(input);

  return withWriteLock(async () => {
    const id = await taskRepository.addTask(
      task.title,
      task.description,
      task.due_date,
      task.duration,
      task.importance,
    );

    if (task.status !== DEFAULT_STATUS) {
      await taskRepository.updateTaskPartial(id, { status: task.status });
    }

    return getTaskById(id);
  });
}

/** Full replace (PUT). Fields left out fall back to their defaults. */
export function replaceTask(taskId, input) {
  const task = normalizeTask(input);

  return withWriteLock(async () => {
    const existing = await taskRepository.getTaskById(taskId);
    if (!existing) return null;

    await taskRepository.updateTask(
      taskId,
      task.title,
      task.description,
      task.due_date,
      task.duration,
      task.importance,
      task.status,
    );

    return getTaskById(taskId);
  });
}

/** Partial update (PATCH). Only the supplied fields change. */
export function updateTaskFields(taskId, input) {
  if (input === null || typeof input !== 'object') {
    return Promise.reject(httpError(400, 'Request body must be a JSON object'));
  }

  const changes = {};
  for (const [key, value] of Object.entries(input)) {
    if (!PATCHABLE_FIELDS.includes(key)) {
      return Promise.reject(httpError(400, `Cannot update field "${key}"`));
    }
    changes[key] = value;
  }

  if (Object.keys(changes).length === 0) {
    return Promise.reject(httpError(400, 'No fields provided to update'));
  }

  try {
    validatePatch(changes);
  } catch (error) {
    return Promise.reject(error);
  }

  return withWriteLock(async () => {
    const existing = await taskRepository.getTaskById(taskId);
    if (!existing) return null;

    await taskRepository.updateTaskPartial(taskId, changes);
    return getTaskById(taskId);
  });
}

/** Validate the fields present in a PATCH body, in place. */
function validatePatch(changes) {
  if ('title' in changes) {
    const title = typeof changes.title === 'string' ? changes.title.trim() : '';
    if (!title) throw httpError(400, '"title" cannot be empty');
    changes.title = title;
  }

  if ('importance' in changes) {
    const importance = parseInteger(changes.importance);
    if (!Number.isInteger(importance) || importance < IMPORTANCE_MIN || importance > IMPORTANCE_MAX) {
      throw httpError(400, `"importance" must be an integer between ${IMPORTANCE_MIN} and ${IMPORTANCE_MAX}`);
    }
    changes.importance = importance;
  }

  if ('duration' in changes && changes.duration !== null) {
    const duration = parseInteger(changes.duration);
    if (!Number.isInteger(duration)) throw httpError(400, '"duration" must be an integer');
    changes.duration = duration;
  }

  if ('status' in changes && !TASK_STATUSES.includes(changes.status)) {
    throw httpError(400, `"status" must be one of ${TASK_STATUSES.join(', ')}`);
  }

  if ('due_date' in changes && changes.due_date !== null && !isIsoDate(String(changes.due_date))) {
    throw httpError(400, '"due_date" must be YYYY-MM-DD');
  }
}

/** Delete a task. Returns true when a row was removed. */
export function deleteTask(taskId) {
  return withWriteLock(async () => {
    const changes = await taskRepository.deleteTask(taskId);
    return changes > 0;
  });
}

/** Validate a `{ steps: [...] }` body and return trimmed steps. */
function normalizeSteps(input) {
  if (input === null || typeof input !== 'object') {
    throw httpError(400, 'Request body must be a JSON object');
  }

  const { steps } = input;
  if (!Array.isArray(steps) || steps.length === 0) {
    throw httpError(400, '"steps" must be a non-empty array');
  }
  if (!steps.every((step) => typeof step === 'string' && step.trim())) {
    throw httpError(400, '"steps" must all be non-empty strings');
  }

  return steps.map((step) => step.trim());
}

/** Saved steps for a task, or `null` when the task does not exist. */
export async function getTaskSteps(taskId) {
  const steps = await taskRepository.getTaskSteps(taskId);
  return steps === null ? null : { task_id: taskId, steps };
}

/** Replace the saved steps for a task, or `null` when the task does not exist. */
export function saveTaskSteps(taskId, input) {
  const steps = normalizeSteps(input);

  return withWriteLock(async () => {
    const saved = await taskRepository.saveTaskSteps(taskId, steps);
    return saved === null ? null : { task_id: taskId, steps: saved };
  });
}

/** Remove all saved steps for a task. Returns false when the task does not exist. */
export function deleteTaskSteps(taskId) {
  return withWriteLock(async () => {
    const task = await taskRepository.getTaskById(taskId);
    if (!task) return false;

    await run(`DELETE FROM ${TASK_STEPS_TABLE} WHERE task_id = ?`, [taskId]);
    return true;
  });
}

export async function countTasks() {
  const rows = await all(`SELECT COUNT(*) AS count FROM ${TASKS_TABLE}`);
  return rows[0].count;
}

/** Clear the table and insert the supplied tasks in a single transaction. */
export function replaceTasks(tasks) {
  return withWriteLock(async () => {
    await withTransaction(async () => {
      await run(`DELETE FROM ${TASKS_TABLE}`);
      try {
        await run(`DELETE FROM sqlite_sequence WHERE name = '${TASKS_TABLE}'`);
      } catch {
        // sqlite_sequence only exists once an AUTOINCREMENT row has been written.
      }
      await insertMany(tasks);
    });

    return tasks.length;
  });
}

/** Insert tasks without clearing the table. */
export function appendTasks(tasks) {
  return withWriteLock(async () => {
    await withTransaction(() => insertMany(tasks));
    return tasks.length;
  });
}
