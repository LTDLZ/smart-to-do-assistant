import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('PUT /api/tasks/:id replaces every field', async () => {
  await api(srv.base, '/api/load-sample-data');

  const res = await api(
    srv.base,
    '/api/tasks/1',
    json('PUT', {
      title: 'Replaced title',
      description: 'Replaced description',
      due_date: '2026-12-24',
      duration: 15,
      importance: 2,
      status: 'Completed',
    }),
  );

  assert.equal(res.status, 200);
  assert.equal(res.body.task_id, 1);
  assert.equal(res.body.title, 'Replaced title');
  assert.equal(res.body.description, 'Replaced description');
  assert.equal(res.body.due_date, '2026-12-24');
  assert.equal(res.body.duration, 15);
  assert.equal(res.body.importance, 2);
  assert.equal(res.body.status, 'Completed');
});

test('PUT /api/tasks/:id persists the change', async () => {
  const fetched = await api(srv.base, '/api/tasks/1');
  assert.equal(fetched.body.title, 'Replaced title');
  assert.equal(fetched.body.status, 'Completed');
});

test('PUT /api/tasks/:id returns 404 for an unknown id', async () => {
  const res = await api(srv.base, '/api/tasks/99999', json('PUT', { title: 'Ghost' }));
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Task not found');
});

test('PUT /api/tasks/:id rejects a missing title', async () => {
  const res = await api(srv.base, '/api/tasks/1', json('PUT', { importance: 3 }));
  assert.equal(res.status, 400);
  assert.equal(res.body.error, '"title" is required');
});
