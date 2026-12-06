import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('POST /api/tasks creates a task and returns 201', async () => {
  const res = await api(
    srv.base,
    '/api/tasks',
    json('POST', {
      title: 'Write API tests',
      description: 'Cover the new endpoints',
      due_date: '2026-12-31',
      duration: 45,
      importance: 4,
    }),
  );

  assert.equal(res.status, 201);
  assert.ok(Number.isInteger(res.body.task_id));
  assert.equal(res.body.title, 'Write API tests');
  assert.equal(res.body.description, 'Cover the new endpoints');
  assert.equal(res.body.duration, 45);
  assert.equal(res.body.importance, 4);
  assert.equal(res.body.status, 'Pending');
});

test('POST /api/tasks persists the row', async () => {
  const created = await api(srv.base, '/api/tasks', json('POST', { title: 'Persisted task' }));

  const fetched = await api(srv.base, `/api/tasks/${created.body.task_id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.title, 'Persisted task');
});

test('POST /api/tasks accepts an explicit status', async () => {
  const res = await api(
    srv.base,
    '/api/tasks',
    json('POST', { title: 'Already going', status: 'In Progress' }),
  );
  assert.equal(res.status, 201);
  assert.equal(res.body.status, 'In Progress');
});

test('POST /api/tasks rejects a missing title', async () => {
  const res = await api(srv.base, '/api/tasks', json('POST', { description: 'no title' }));
  assert.equal(res.status, 400);
  assert.equal(res.body.error, '"title" is required');
});

test('POST /api/tasks rejects importance outside 1-5', async () => {
  const res = await api(srv.base, '/api/tasks', json('POST', { title: 'Bad', importance: 9 }));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /importance/);
});

test('POST /api/tasks rejects an invalid status', async () => {
  const res = await api(srv.base, '/api/tasks', json('POST', { title: 'Bad', status: 'Nope' }));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /status/);
});
