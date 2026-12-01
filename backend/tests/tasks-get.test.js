import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('GET /api/tasks/:id returns one task', async () => {
  await api(srv.base, '/api/load-sample-data');

  const res = await api(srv.base, '/api/tasks/1');
  assert.equal(res.status, 200);
  assert.equal(res.body.task_id, 1);
  assert.equal(typeof res.body.title, 'string');
  assert.ok(res.body.urgency >= 1 && res.body.urgency <= 5);
});

test('GET /api/tasks/:id returns 404 for an unknown id', async () => {
  const res = await api(srv.base, '/api/tasks/99999');
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Task not found');
});

test('GET /api/tasks/:id returns 400 for a non-numeric id', async () => {
  const res = await api(srv.base, '/api/tasks/abc');
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Invalid task ID');
});
