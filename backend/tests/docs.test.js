import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('GET /api/openapi.json returns the OpenAPI spec', async () => {
  const res = await api(srv.base, '/api/openapi.json');
  assert.equal(res.status, 200);
  assert.match(res.body.openapi, /^3\./);
  assert.equal(res.body.info.title, 'Smart To-Do Assistant API');
});

test('the spec documents every route the app exposes', async () => {
  const { body: spec } = await api(srv.base, '/api/openapi.json');
  const documented = Object.keys(spec.paths);

  const expected = [
    '/api/health',
    '/api/tasks',
    '/api/tasks/pending',
    '/api/tasks/in-progress',
    '/api/tasks/completed',
    '/api/tasks/{taskID}',
    '/api/tasks/{taskID}/breakdown',
    '/api/tasks/{taskID}/steps',
    '/api/load-sample-data',
  ];

  for (const path of expected) {
    assert.ok(documented.includes(path), `spec is missing ${path}`);
  }
});

test('GET /api/docs serves the Swagger UI page', async () => {
  const res = await api(srv.base, '/api/docs/');
  assert.equal(res.status, 200);
  assert.equal(typeof res.body, 'string');
});
