import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Point the data layer at a throwaway file before importing the service.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stda-urgency-'));
process.env.DB_FILE = path.join(dir, 'test.db');

const { urgencyFor } = await import('../src/services/tasks.service.js');
const { default: db } = await import('../database/db.js');

const today = new Date(2026, 11, 1); // 2026-12-01, local midnight

after(() => {
  db.close(() => {});
});

test('urgency is 5 for overdue or due today', () => {
  assert.equal(urgencyFor('2026-11-30', today), 5);
  assert.equal(urgencyFor('2026-12-01', today), 5);
});

test('urgency buckets by days until due', () => {
  assert.equal(urgencyFor('2026-12-02', today), 4); // 1 day
  assert.equal(urgencyFor('2026-12-03', today), 4); // 2 days
  assert.equal(urgencyFor('2026-12-04', today), 3); // 3 days
  assert.equal(urgencyFor('2026-12-06', today), 3); // 5 days
  assert.equal(urgencyFor('2026-12-07', today), 2); // 6 days
  assert.equal(urgencyFor('2026-12-11', today), 2); // 10 days
  assert.equal(urgencyFor('2026-12-12', today), 1); // 11 days
});

test('urgency is 1 without a usable due date', () => {
  assert.equal(urgencyFor(null, today), 1);
  assert.equal(urgencyFor('not-a-date', today), 1);
});
