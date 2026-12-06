import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Boot the Express app against a throwaway SQLite file so tests never touch the
 * development database. Returns a base URL and a close() that cleans up.
 */
export async function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stda-test-'));
  process.env.DB_FILE = path.join(dir, 'test.db');
  process.env.NODE_ENV = 'test';

  // Import after DB_FILE is set: the database layer reads it once, on load.
  const { default: db } = await import('../database/db.js');
  const { config } = await import('../src/config.js');

  await new Promise((resolve, reject) => {
    db.exec(fs.readFileSync(config.schemaFile, 'utf8'), (err) => (err ? reject(err) : resolve()));
  });

  const { createApp } = await import('../src/app.js');
  const server = createApp().listen(0);
  await once(server, 'listening');

  return {
    base: `http://127.0.0.1:${server.address().port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await new Promise((resolve) => db.close(resolve));

      // Best effort: on Windows the file handle can linger for a moment.
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch {
        /* the OS will clean up its temp directory */
      }
    },
  };
}

/** Fetch that always parses a JSON body when there is one. */
export async function api(base, route, options = {}) {
  const res = await fetch(base + route, options);
  const text = await res.text();

  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  return { status: res.status, body };
}

/** Convenience for JSON requests. */
export function json(method, payload) {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  };
}
