import fs from 'node:fs';
import process from 'node:process';
import { createApp } from './app.js';
import { config } from './config.js';
import db from '../database/db.js';

function exec(sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (error) => (error ? reject(error) : resolve()));
  });
}

// Connection settings first, then the shared schema.
await exec(`PRAGMA busy_timeout = ${config.db.busyTimeoutMs}`);
await exec('PRAGMA journal_mode = WAL');
await exec(fs.readFileSync(config.schemaFile, 'utf8'));

const server = createApp().listen(config.port, () => {
  console.log(`Smart To-Do Assistant API listening on http://localhost:${config.port}`);
});

function shutdown(signal) {
  console.log(`\n${signal} received, shutting down.`);

  server.close(() => {
    db.close(() => process.exit(0));
  });

  // Don't hang forever if a connection refuses to close.
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
