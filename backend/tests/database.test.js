import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

// The same connection the app uses. Importing gives the cached instance.
const { default: db } = await import('../database/db.js');

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
  });
}

test('the API runs against a real SQLite file on disk, not a mock', () => {
  assert.ok(process.env.DB_FILE, 'DB_FILE should point at a file');
  assert.ok(fs.existsSync(process.env.DB_FILE), 'the database file should exist on disk');
  assert.ok(fs.statSync(process.env.DB_FILE).size > 0, 'the database file should not be empty');
});

test('the database has the real schema, including task_steps', async () => {
  const tables = (await all("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"))
    .map((row) => row.name);

  assert.ok(tables.includes('tasks'), `missing tasks table (found: ${tables.join(', ')})`);
  assert.ok(tables.includes('task_steps'), `missing task_steps table (found: ${tables.join(', ')})`);
});

test('rows written through the API are persisted in SQLite', async () => {
  await api(srv.base, '/api/load-sample-data');

  const created = await api(srv.base, '/api/tasks', json('POST', { title: 'Persisted', importance: 4 }));
  const id = created.body.task_id;

  const [row] = await all('SELECT title, status, importance FROM tasks WHERE task_id = ?', [id]);
  assert.equal(row.title, 'Persisted');
  assert.equal(row.status, 'Pending');
  assert.equal(row.importance, 4);
});

test('steps saved through the API land in the task_steps table', async () => {
  await api(srv.base, '/api/load-sample-data');
  await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['Alpha', 'Beta'] }));

  const rows = await all('SELECT step_number, step_text FROM task_steps WHERE task_id = 1 ORDER BY step_number');
  assert.deepEqual(rows, [
    { step_number: 1, step_text: 'Alpha' },
    { step_number: 2, step_text: 'Beta' },
  ]);
});

test('DELETE steps really removes the rows from the table', async () => {
  await api(srv.base, '/api/tasks/1/steps', { method: 'DELETE' });

  const rows = await all('SELECT step_id FROM task_steps WHERE task_id = 1');
  assert.equal(rows.length, 0);
});
