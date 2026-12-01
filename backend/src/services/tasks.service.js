import db from '../../database/db.js';
import * as taskRepository from '../../database/taskRepository.js';
import { httpError } from '../utils/errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const VALID_STATUSES = ['Pending', 'In Progress', 'Completed'];
const PATCHABLE_FIELDS = ['title', 'description', 'due_date', 'duration', 'importance', 'status'];

/** Accepted `?status=` values, keyed lowercase. `all` means no filter. */
const STATUS_FILTERS = Object.fromEntries(
  VALID_STATUSES.map((status) => [status.toLowerCase(), status]),
);
STATUS_FILTERS.all = 'all';

function normalizeStatusFilter(value) {
  if (value === undefined || value === null || value === '') return 'Pending';

  const filter = STATUS_FILTERS[String(value).trim().toLowerCase()];
  if (!filter) {
    throw httpError(400, '"status" must be Pending, In Progress, Completed or all');
  }
  return filter;
}

const INSERT_SQL = `
  INSERT INTO tasks (task_id, title, description, due_date, duration, importance, status)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) reject(err);
      else resolve({ changes: this.changes, lastID: this.lastID });
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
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
  for (const row of rows) {
    await run(INSERT_SQL, [
      row.task_id,
      row.title,
      row.description,
      row.due_date,
      row.duration,
      row.importance,
      row.status,
    ]);
  }
}

/** Local midnight, so "today" is the server's calendar day rather than UTC. */
function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Urgency from 1 (not urgent) to 5 (overdue or due today), derived from the
 * due date. Buckets keep the value stable and easy to explain.
 */
export function urgencyFor(dueDate, today = startOfToday()) {
  if (!dueDate) return 1;

  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return 1;

  const days = Math.round((due - today) / DAY_MS);
  if (days <= 0) return 5;
  if (days <= 2) return 4;
  if (days <= 5) return 3;
  if (days <= 10) return 2;
  return 1;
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

  const importance = input.importance === undefined || input.importance === null
    ? 3
    : Number(input.importance);
  if (!Number.isInteger(importance) || importance < 1 || importance > 5) {
    throw httpError(400, '"importance" must be an integer between 1 and 5');
  }

  const duration = input.duration === undefined || input.duration === null
    ? null
    : Number(input.duration);
  if (duration !== null && !Number.isInteger(duration)) {
    throw httpError(400, '"duration" must be an integer');
  }

  const status = input.status === undefined || input.status === null
    ? 'Pending'
    : String(input.status);
  if (!VALID_STATUSES.includes(status)) {
    throw httpError(400, `"status" must be one of ${VALID_STATUSES.join(', ')}`);
  }

  return {
    title,
    description: input.description ?? null,
    due_date: input.due_date ?? null,
    duration,
    importance,
    status,
  };
}

/**
 * Tasks for one status (default `Pending`), most urgent first. Pass
 * `status: 'all'` for every task. Urgency is computed from `due_date` on each
 * request, so it changes as tasks come due.
 */
export async function listTasks({ status } = {}) {
  const filter = normalizeStatusFilter(status);
  const today = startOfToday();
  const rows = await taskRepository.getAllTasks();

  return rows
    .filter((row) => filter === 'all' || row.status === filter)
    .map((row) => ({ ...row, urgency: urgencyFor(row.due_date, today) }))
    .sort(compareTasks);
}

export async function getTaskById(taskId) {
  const row = await taskRepository.getTaskById(taskId);
  return row ? withUrgency(row) : null;
}

export async function createTask(input) {
  const task = normalizeTask(input);
  const id = await taskRepository.addTask(
    task.title,
    task.description,
    task.due_date,
    task.duration,
    task.importance,
  );

  if (task.status !== 'Pending') {
    await taskRepository.updateTaskPartial(id, { status: task.status });
  }

  return getTaskById(id);
}

/** Full replace (PUT). Fields left out fall back to their defaults. */
export async function replaceTask(taskId, input) {
  const task = normalizeTask(input);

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
}

/** Partial update (PATCH). Only the supplied fields change. */
export async function updateTaskFields(taskId, input) {
  if (input === null || typeof input !== 'object') {
    throw httpError(400, 'Request body must be a JSON object');
  }

  const changes = {};
  for (const [key, value] of Object.entries(input)) {
    if (!PATCHABLE_FIELDS.includes(key)) {
      throw httpError(400, `Cannot update field "${key}"`);
    }
    changes[key] = value;
  }

  const fields = Object.keys(changes);
  if (fields.length === 0) throw httpError(400, 'No fields provided to update');

  if ('title' in changes) {
    const title = typeof changes.title === 'string' ? changes.title.trim() : '';
    if (!title) throw httpError(400, '"title" cannot be empty');
    changes.title = title;
  }
  if ('importance' in changes) {
    const importance = Number(changes.importance);
    if (!Number.isInteger(importance) || importance < 1 || importance > 5) {
      throw httpError(400, '"importance" must be an integer between 1 and 5');
    }
    changes.importance = importance;
  }
  if ('duration' in changes && changes.duration !== null) {
    const duration = Number(changes.duration);
    if (!Number.isInteger(duration)) throw httpError(400, '"duration" must be an integer');
    changes.duration = duration;
  }
  if ('status' in changes && !VALID_STATUSES.includes(changes.status)) {
    throw httpError(400, `"status" must be one of ${VALID_STATUSES.join(', ')}`);
  }

  const existing = await taskRepository.getTaskById(taskId);
  if (!existing) return null;

  await taskRepository.updateTaskPartial(taskId, changes);
  return getTaskById(taskId);
}

/** Delete a task. Returns true when a row was removed. */
export async function deleteTask(taskId) {
  const changes = await taskRepository.deleteTask(taskId);
  return changes > 0;
}

export async function countTasks() {
  const rows = await all('SELECT COUNT(*) AS count FROM tasks');
  return rows[0].count;
}

/** Clear the table and insert the supplied tasks in a single transaction. */
export async function replaceTasks(tasks) {
  await withTransaction(async () => {
    await run('DELETE FROM tasks');
    try {
      await run("DELETE FROM sqlite_sequence WHERE name = 'tasks'");
    } catch {
      // sqlite_sequence only exists once an AUTOINCREMENT row has been written.
    }
    await insertMany(tasks);
  });

  return tasks.length;
}

/** Insert tasks without clearing the table. */
export async function appendTasks(tasks) {
  await withTransaction(() => insertMany(tasks));
  return tasks.length;
}
