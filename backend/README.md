# Smart To-Do Assistant - Backend

Express API over SQLite. The database layer (`backend/database/`) is Elina's;
this app is the HTTP layer on top of it.

## Run

```bash
cd backend
npm install
npm start
```

Server runs on `http://localhost:3000`. Needs Node 22.9+. `npm run dev` restarts
on file changes.

The table starts empty, so load the dataset first:

```bash
curl.exe "http://localhost:3000/api/load-sample-data"
```

In PowerShell use `curl.exe`, not `curl` (that's an alias for `Invoke-WebRequest`).

## Layout

```
smart-to-do-assistant/
├── database/                       shared schema + dataset
│   ├── schema.sql                  tasks table
│   ├── ER-diagram.png
│   └── data/checkpoint2-tasks.csv
└── backend/
    ├── database/                   data layer (CommonJS)
    │   ├── package.json            scopes this folder to CommonJS
    │   ├── db.js                   sqlite3 connection, runs the schema
    │   └── taskRepository.js       CRUD, getTaskById, updateTaskPartial
    ├── data/
    │   ├── checkpoint2-tasks.csv   default dataset (30 tasks)
    │   └── sample-tasks.csv
    ├── src/
    │   ├── server.js               starts the server
    │   ├── app.js                  express app and middleware
    │   ├── config.js               env vars and paths
    │   ├── routes/
    │   │   ├── index.js            mounts the /api routers
    │   │   ├── tasks.routes.js     GET /api/tasks, POST /api/tasks/:id/breakdown
    │   │   └── admin.routes.js     GET /api/load-sample-data
    │   ├── services/
    │   │   ├── tasks.service.js    async adapter over taskRepository + urgency
    │   │   └── ai.service.js       OpenAI task breakdown
    │   └── utils/csv.js            csv parsing and validation
    ├── tests/                      API tests (one file per endpoint)
    ├── test-*.cjs                  database-layer tests
    ├── openapi.json                OpenAPI 3.1 spec
    ├── .env.example
    └── package.json
```

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | health check |
| GET | `/api/tasks` | all tasks, most urgent first |
| GET | `/api/tasks/pending` | pending tasks only |
| GET | `/api/tasks/in-progress` | in-progress tasks only |
| GET | `/api/tasks/completed` | completed tasks only |
| POST | `/api/tasks` | create a task |
| GET | `/api/tasks/:id` | one task |
| PUT | `/api/tasks/:id` | replace a task |
| PATCH | `/api/tasks/:id` | update some fields |
| DELETE | `/api/tasks/:id` | delete a task |
| POST | `/api/tasks/:id/breakdown` | AI steps for a task |
| GET | `/api/tasks/:id/steps` | saved steps for a task |
| POST | `/api/tasks/:id/steps` | save steps (replaces existing) |
| PUT | `/api/tasks/:id/steps` | save steps (replaces existing) |
| DELETE | `/api/tasks/:id/steps` | clear saved steps |
| GET | `/api/load-sample-data` | load the dataset |

### GET /api/health

```json
{ "status": "ok" }
```

### GET /api/tasks

All tasks, most urgent first. For a single status use `/api/tasks/pending`,
`/api/tasks/in-progress` or `/api/tasks/completed`.

`urgency` is computed from `due_date` on every request: 5 means overdue or due
today, 1 means 11+ days out or no due date. Ties break by due date, then
importance.

```bash
curl.exe "http://localhost:3000/api/tasks"
curl.exe "http://localhost:3000/api/tasks/completed"
```

```json
[
  {
    "task_id": 1,
    "title": "Submit ITEC 4020 project proposal",
    "description": "Upload the proposal spreadsheet to the shared drive, then notify the team",
    "due_date": "2026-11-20",
    "duration": 90,
    "importance": 5,
    "urgency": 5,
    "status": "Pending"
  }
]
```

### POST /api/tasks

Creates a task. Only `title` is required. Returns 201.

```bash
curl.exe -X POST "http://localhost:3000/api/tasks" -H "Content-Type: application/json" -d "{\"title\":\"Write the report\",\"due_date\":\"2026-12-10\",\"importance\":4}"
```

### GET /api/tasks/:id

```bash
curl.exe "http://localhost:3000/api/tasks/1"
```

404 when the task doesn't exist.

### PUT /api/tasks/:id and PATCH /api/tasks/:id

`PUT` replaces the whole task. `PATCH` changes only the fields you send.

```bash
curl.exe -X PATCH "http://localhost:3000/api/tasks/1" -H "Content-Type: application/json" -d "{\"status\":\"Completed\"}"
```

### DELETE /api/tasks/:id

```bash
curl.exe -X DELETE "http://localhost:3000/api/tasks/1"
```

204 on success, 404 if it doesn't exist.

### POST /api/tasks/:taskID/breakdown

Asks OpenAI for 3-5 actionable steps for one task. Needs `OPENAI_API_KEY`.

```bash
curl.exe -X POST "http://localhost:3000/api/tasks/1/breakdown"
```

```json
{ "task_id": 1, "steps": ["Draft the outline", "Fill in the budget", "Send for review"] }
```

### GET, POST, PUT, DELETE /api/tasks/:id/steps

Steps saved for a task. `POST` and `PUT` do the same thing: they replace whatever
was saved before. `DELETE` clears them.

```bash
curl.exe "http://localhost:3000/api/tasks/1/steps"
curl.exe -X POST "http://localhost:3000/api/tasks/1/steps" -H "Content-Type: application/json" -d "{\"steps\":[\"Draft the outline\",\"Write the body\",\"Proofread\"]}"
curl.exe -X DELETE "http://localhost:3000/api/tasks/1/steps"
```

```json
{ "task_id": 1, "steps": ["Draft the outline", "Write the body", "Proofread"] }
```

With nothing saved, `steps` is `[]`. A missing task returns 404, and an empty or
blank step list returns 400. `DELETE` returns 204, even when nothing was saved.

### GET /api/load-sample-data

Reads `data/checkpoint2-tasks.csv` and loads it. `mode=replace` (default) clears
the table first, `mode=append` adds rows with new ids.

```bash
curl.exe "http://localhost:3000/api/load-sample-data"
curl.exe "http://localhost:3000/api/load-sample-data?mode=append"
```

```json
{
  "message": "Loaded 30 task(s) from the sample CSV.",
  "mode": "replace",
  "source": "...\\backend\\data\\checkpoint2-tasks.csv",
  "inserted": 30,
  "totalTasks": 30
}
```

Errors are JSON: `{"error": "..."}`. 400 for bad input, 404 for a missing task,
500 for anything unexpected (like a missing `OPENAI_API_KEY`).

## Database

One table, defined in `database/schema.sql`:

```sql
CREATE TABLE IF NOT EXISTS tasks (
    task_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT,
    duration INTEGER,
    importance INTEGER NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
    status TEXT NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'In Progress', 'Completed'))
);
```

The file is `backend/database/tasks.db`. To reset it, stop the server and delete
`backend/database/tasks.db*`, then start again.

## API docs

The app serves its own OpenAPI 3.1 spec and a Swagger UI:

- `http://localhost:3000/api/docs` — interactive docs, with a "Try it out" button
- `http://localhost:3000/api/openapi.json` — the raw spec

The spec lives in `backend/openapi.json`. `tests/docs.test.js` fails if a route is
missing from it, so the two stay in sync.

## Tests

```bash
cd backend
npm test
```

One file per endpoint in `tests/`, run against a **real SQLite database** — a
throwaway file per test file, opened with the same `sqlite3` driver and the same
`schema.sql` as the app. Nothing is mocked: the tests start the Express app,
call it over HTTP, and the data really goes to disk. They use a temp file so your
`backend/database/tasks.db` is never touched.

`tests/database.test.js` asserts that directly: the file exists, has the real
schema (`tasks` + `task_steps`), and rows written over HTTP are readable back
from the table.

The `test-*.cjs` files in `backend/` are Elina's database-layer tests;
`test-dataset.cjs` reads task JSON on stdin.

## CSV format

Header row required. `title` is required. `importance` is 1-5 (default 3).
`status` is `Pending`, `In Progress` or `Completed` (default `Pending`). Blank
cells become `NULL`. Urgency is not in the CSV; it is calculated by the API.

```
task_id,title,description,due_date,duration,importance,status
1,Submit ITEC 4020 project proposal,"Upload the proposal spreadsheet to the shared drive, then notify the team",2026-11-20,90,5,Pending
```

## Config

Copy `.env.example` to `.env`.

| Variable | Default |
| --- | --- |
| `PORT` | `3000` |
| `DB_FILE` | `./database/tasks.db` |
| `SAMPLE_DATA_FILE` | `./data/checkpoint2-tasks.csv` |
| `OPENAI_API_KEY` | (empty) |
| `OPENAI_MODEL` | `gpt-4o-mini` |
| `NODE_ENV` | `development` |

## Deploying to AWS (EC2)

One Ubuntu instance running the API with Node. Deploy the **whole repo**, not
just `backend/` — the API reads its schema from `database/schema.sql` at the repo
root, so a backend-only deploy fails at startup with `ENOENT`. Both folders are
required.

**1. Launch the instance.** Ubuntu 22.04 or newer; `t3.micro` is enough. In the
security group, allow inbound SSH (22) and the API port (3000, or 80 if you put
nginx in front).

**2. Install Node and git.**

```bash
sudo apt-get update
sudo apt-get install -y git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # v22.9 or newer
```

If `npm install` later fails building `sqlite3`, add the build tools and retry:
`sudo apt-get install -y build-essential python3`.

**3. Clone and install.**

```bash
git clone https://github.com/LTDLZ/smart-to-do-assistant.git
cd smart-to-do-assistant/backend
npm install
```

**4. Configure.** Create `.env` (it's git-ignored, so it isn't in the clone):

```bash
cp .env.example .env
nano .env
```

```
PORT=3000
NODE_ENV=production
OPENAI_API_KEY=sk-...
```

`DB_FILE` defaults to `backend/database/tasks.db`.

**5. Seed the data (optional).**

```bash
curl "http://localhost:3000/api/load-sample-data"
```

**6. Keep it running with pm2.** `pm2 start npm -- start` is the reliable form,
because it runs the `start` script and therefore picks up `.env`.

```bash
sudo npm install -g pm2
pm2 start npm --name todo-api -- start
pm2 save
pm2 startup   # run the command it prints
```

**7. Open it.**

- API docs: `http://<ec2-public-ip>:3000/api/docs`
- The Swagger "Try it out" button hits the same host that served the page, so it
  works on the instance without editing the spec.

To ship an update: `git pull && npm install && pm2 restart todo-api`.

Two things to know:

- `/api/docs` is always on, so anyone with the URL can read and call the API.
  Fine for a course demo; add auth if it needs to be locked down.
- The database file is created on the instance and is git-ignored, so it starts
  empty. Run step 5 after the first deploy.
