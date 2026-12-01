import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

/** Loads the 30-task dataset, then moves task 1 to Completed and task 2 to In Progress. */
async function seedStatuses() {
  await api(srv.base, '/api/load-sample-data');
  await api(srv.base, '/api/tasks/1', json('PATCH', { status: 'Completed' }));
  await api(srv.base, '/api/tasks/2', json('PATCH', { status: 'In Progress' }));
}

test('GET /api/tasks defaults to Pending', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks');
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 28);
  assert.ok(res.body.every((t) => t.status === 'Pending'));
});

test('GET /api/tasks?status=Completed returns only completed tasks', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks?status=Completed');
  assert.equal(res.body.length, 1);
  assert.deepEqual(res.body.map((t) => t.task_id), [1]);
});

test('GET /api/tasks?status=In Progress works when URL-encoded', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks?status=' + encodeURIComponent('In Progress'));
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].status, 'In Progress');
  assert.equal(res.body[0].task_id, 2);
});

test('GET /api/tasks?status=all returns every task', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks?status=all');
  assert.equal(res.body.length, 30);
});

test('GET /api/tasks rejects an unknown status', async () => {
  const res = await api(srv.base, '/api/tasks?status=Nope');
  assert.equal(res.status, 400);
  assert.match(res.body.error, /status/);
});

test('GET /api/tasks adds a computed urgency between 1 and 5', async () => {
  const res = await api(srv.base, '/api/tasks?status=all');
  for (const task of res.body) {
    assert.ok(Number.isInteger(task.urgency), `urgency not an integer for ${task.task_id}`);
    assert.ok(task.urgency >= 1 && task.urgency <= 5);
  }
});

test('GET /api/tasks is sorted by urgency desc, then due_date asc, then importance desc', async () => {
  const { body: tasks } = await api(srv.base, '/api/tasks?status=all');

  for (let i = 1; i < tasks.length; i++) {
    const a = tasks[i - 1];
    const b = tasks[i];

    assert.ok(b.urgency <= a.urgency, `urgency went up at index ${i}`);

    if (b.urgency === a.urgency) {
      const ad = a.due_date ?? '9999-99-99';
      const bd = b.due_date ?? '9999-99-99';
      assert.ok(bd >= ad, `due_date not ascending at index ${i}`);

      if (bd === ad) {
        assert.ok(b.importance <= a.importance, `importance not descending at index ${i}`);
      }
    }
  }
});
