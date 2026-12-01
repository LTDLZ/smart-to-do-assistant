import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('PATCH /api/tasks/:id updates only the supplied field', async () => {
  await api(srv.base, '/api/load-sample-data');
  const before = (await api(srv.base, '/api/tasks/1')).body;

  const res = await api(srv.base, '/api/tasks/1', json('PATCH', { status: 'Completed' }));
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'Completed');

  // Everything else is untouched.
  assert.equal(res.body.title, before.title);
  assert.equal(res.body.description, before.description);
  assert.equal(res.body.due_date, before.due_date);
  assert.equal(res.body.duration, before.duration);
  assert.equal(res.body.importance, before.importance);
});

test('PATCH /api/tasks/:id updates several fields at once', async () => {
  const res = await api(
    srv.base,
    '/api/tasks/1',
    json('PATCH', { title: 'Patched title', importance: 5 }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.title, 'Patched title');
  assert.equal(res.body.importance, 5);
});

test('PATCH /api/tasks/:id rejects an unknown field', async () => {
  const res = await api(srv.base, '/api/tasks/1', json('PATCH', { urgency: 5 }));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Cannot update field/);
});

test('PATCH /api/tasks/:id rejects an empty body', async () => {
  const res = await api(srv.base, '/api/tasks/1', json('PATCH', {}));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /No fields/);
});

test('PATCH /api/tasks/:id rejects an invalid status', async () => {
  const res = await api(srv.base, '/api/tasks/1', json('PATCH', { status: 'Nope' }));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /status/);
});

test('PATCH /api/tasks/:id returns 404 for an unknown id', async () => {
  const res = await api(srv.base, '/api/tasks/99999', json('PATCH', { status: 'Completed' }));
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Task not found');
});
