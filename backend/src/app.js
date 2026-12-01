import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import routes from './routes/index.js';
import { config } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '../../frontend');
const openapi = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../openapi.json'), 'utf8'));

export function createApp() {
  const app = express();

  app.use(express.json());

  // Simple health check for deployments / smoke tests.
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', routes);

  // API documentation (OpenAPI 3.1 spec + Swagger UI).
  app.get('/api/openapi.json', (req, res) => res.json(openapi));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapi, { customSiteTitle: 'Smart To-Do Assistant API' }),
  );

  app.use(express.static(frontendDir));

  // Unknown route
  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  // Central error handler (keeps JSON responses consistent).
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (!config.isTest) console.error(err);
    // SQLite CHECK/NOT NULL violations are bad input, not server faults.
    const isConstraint = typeof err.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT');
    res.status(err.status || (isConstraint ? 400 : 500)).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}
