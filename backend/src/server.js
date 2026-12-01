import fs from 'node:fs';
import process from 'node:process';
import { createApp } from './app.js';
import { config } from './config.js';
import db from '../database/db.js';

/** Apply the shared schema and resolve once the table exists. */
function ensureSchema() {
  return new Promise((resolve, reject) => {
    const schema = fs.readFileSync(config.schemaFile, 'utf8');
    db.exec(schema, (err) => (err ? reject(err) : resolve()));
  });
}

await ensureSchema();

const app = createApp();

app.listen(config.port, () => {
  console.log(`Smart To-Do Assistant API listening on http://localhost:${config.port}`);
});

process.on('SIGINT', () => {
  console.log('\nShutting down.');
  process.exit(0);
});
