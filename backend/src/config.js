import path from 'node:path';
import process from 'node:process';

/** Absolute path to the `backend/` folder (this file lives in `backend/src/`). */
const rootDir = path.resolve(import.meta.dirname, '..');

/** Resolve a possibly-relative path from the backend root. */
const fromRoot = (value) => path.resolve(rootDir, value);

const DEFAULTS = {
  port: 3000,
  busyTimeoutMs: 5000,
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  openaiTimeoutMs: 30000,
};

export const config = {
  port: Number(process.env.PORT) || DEFAULTS.port,
  isTest: process.env.NODE_ENV === 'test',
  // Shared schema, owned by the database layer at the repo root.
  schemaFile: path.resolve(rootDir, '..', 'database', 'schema.sql'),
  sampleDataFile: process.env.SAMPLE_DATA_FILE
    ? fromRoot(process.env.SAMPLE_DATA_FILE)
    : path.join(rootDir, 'data', 'checkpoint2-tasks.csv'),
  db: {
    busyTimeoutMs: Number(process.env.DB_BUSY_TIMEOUT_MS) || DEFAULTS.busyTimeoutMs,
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: (process.env.OPENAI_BASE_URL || DEFAULTS.openaiBaseUrl).replace(/\/+$/, ''),
    model: process.env.OPENAI_MODEL || DEFAULTS.openaiModel,
    timeoutMs: Number(process.env.OPENAI_TIMEOUT_MS) || DEFAULTS.openaiTimeoutMs,
  },
};
