import { parse } from 'csv-parse/sync';
import {
  DEFAULT_IMPORTANCE,
  DEFAULT_STATUS,
  IMPORTANCE_MAX,
  IMPORTANCE_MIN,
  TASK_STATUSES,
} from './constants.js';
import { isIsoDate, parseInteger } from './validation.js';

/** Turn an empty/blank CSV cell into `null`. */
function text(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

/** Parse an integer cell, returning `null` when blank and throwing on garbage. */
function integer(value, column, rowNumber) {
  const raw = text(value);
  if (raw === null) return null;

  const parsed = parseInteger(raw);
  if (!Number.isInteger(parsed)) {
    throw new Error(`Row ${rowNumber}: "${column}" must be an integer (received "${raw}")`);
  }
  return parsed;
}

/**
 * Convert one raw CSV record into a task object that matches the DB schema.
 * Throws a descriptive error when a value would violate a constraint.
 */
function normalizeTask(record, rowNumber) {
  const title = text(record.title);
  if (!title) {
    throw new Error(`Row ${rowNumber}: "title" is required`);
  }

  const importance = integer(record.importance, 'importance', rowNumber) ?? DEFAULT_IMPORTANCE;
  if (importance < IMPORTANCE_MIN || importance > IMPORTANCE_MAX) {
    throw new Error(
      `Row ${rowNumber}: "importance" must be between ${IMPORTANCE_MIN} and ${IMPORTANCE_MAX} (received "${importance}")`,
    );
  }

  const status = text(record.status) ?? DEFAULT_STATUS;
  if (!TASK_STATUSES.includes(status)) {
    throw new Error(
      `Row ${rowNumber}: "status" must be one of ${TASK_STATUSES.join(', ')} (received "${status}")`,
    );
  }

  const dueDate = text(record.due_date);
  if (dueDate !== null && !isIsoDate(dueDate)) {
    throw new Error(`Row ${rowNumber}: "due_date" must be YYYY-MM-DD (received "${dueDate}")`);
  }

  return {
    task_id: integer(record.task_id, 'task_id', rowNumber),
    title,
    description: text(record.description),
    due_date: dueDate,
    duration: integer(record.duration, 'duration', rowNumber),
    importance,
    status,
  };
}

/** Parse CSV contents into validated task objects. */
export function parseTasksCsv(content) {
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  });

  return records.map((record, index) => normalizeTask(record, index + 2)); // +2 => header is line 1
}
