# Smart To-Do Assistant

An ITEC 4020 group project that helps users decide what to work on next and turn large tasks into manageable steps.

## Project materials

- [Short pitch (Google Docs)](https://docs.google.com/document/d/1GziXUBg7MZrLnobckvvulrhLZaYIitdssI6ZT2z7uNI/)
- October project proposal — `docs/project-proposal.xlsx` on `dev/songang` once uploaded. It will be included in the first integration pull request.

## What the app will do

- **Manage tasks.** Create, view, edit, and delete tasks with deadlines, estimated durations, importance levels, and statuses.
- **Recommend what to do next.** Prioritize tasks by urgency and importance.
- **Break down large tasks.** Use an AI model to suggest actionable steps for a selected task.

## Stack and evaluation

| Area | Choice |
| --- | --- |
| Client and server | Web client calling a Node.js and Express REST API |
| Task storage | SQLite |
| Deployment | AWS EC2 |
| AI for task breakdown | OpenAI API (proposed provider) |

We will create sample task records and a labelled test set. We will use Precision@k to evaluate priority recommendations, score task breakdowns with a separate rubric, and measure AI response latency and API cost.

## REST API

The backend is a Node.js and Express API backed by SQLite, served on
`http://localhost:3000`. Setup and run instructions are in `backend/README.md`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET | `/api/tasks` | List all tasks, most urgent first |
| GET | `/api/tasks/pending` | Pending tasks only |
| GET | `/api/tasks/in-progress` | In-progress tasks only |
| GET | `/api/tasks/completed` | Completed tasks only |
| POST | `/api/tasks` | Create a task |
| GET | `/api/tasks/:id` | Get one task |
| PUT | `/api/tasks/:id` | Replace a task |
| PATCH | `/api/tasks/:id` | Update selected fields |
| DELETE | `/api/tasks/:id` | Delete a task |
| POST | `/api/tasks/:id/breakdown` | AI-generated steps for a task |
| GET | `/api/tasks/:id/steps` | Saved steps for a task |
| POST | `/api/tasks/:id/steps` | Save steps (replaces existing) |
| PUT | `/api/tasks/:id/steps` | Save steps (replaces existing) |
| DELETE | `/api/tasks/:id/steps` | Clear saved steps |
| GET | `/api/load-sample-data` | Load the sample dataset |

Notes:

- **Urgency** is calculated from the due date on every request (1 = not urgent, 5 = overdue or due today), so the list comes back in priority order without storing a score.
- Tasks can be listed all at once, or filtered by status via `/api/tasks/pending`, `/api/tasks/in-progress` and `/api/tasks/completed`.
- Interactive API docs: open `http://localhost:3000/api/docs`. The raw OpenAPI 3.1 spec is at `http://localhost:3000/api/openapi.json`.
- Errors return JSON in the form `{ "error": "..." }`.

```bash
curl.exe "http://localhost:3000/api/tasks"
curl.exe "http://localhost:3000/api/tasks/completed"
curl.exe -X POST "http://localhost:3000/api/tasks" -H "Content-Type: application/json" -d "{\"title\":\"Write the report\",\"due_date\":\"2026-12-10\",\"importance\":4}"
```

A task has `task_id`, `title`, `description`, `due_date`, `duration`, `importance` (1-5), `status`, and the computed `urgency`.

## Deployment

The plan is a single AWS EC2 instance running the API with Node. Deploy the whole
repo — both `backend/` and `database/`. The API reads its schema from
`database/schema.sql` at the repo root, so shipping only `backend/` will not
start. Because the app serves its own API docs, once it is up the whole team can
browse and try the API at `http://<host>:3000/api/docs` with nothing to install.

Step-by-step EC2 instructions are in
[`backend/README.md`](backend/README.md#deploying-to-aws-ec2).

## Team branches

| Team member | Working branch |
| --- | --- |
| Songang Li | `dev/songang` |
| Elina Najafi | `dev/elina` |
| Jeeman Khorsheed | `dev/jeeman` |

## Development workflow

1. **Work separately.** Branch from the initial `main` commit and push to your own `dev/*` branch. If you create a task branch, set your own `dev/*` branch as the base of its pull request. Keep `main` README-only during development.
2. **Assemble the demo.** Agree on the shared REST routes and data fields. When all three members are ready, create `integration/demo-1` from `main` and open a pull request from each `dev/*` branch into it. Use merge commits to preserve individual contributions. Resolve conflicts and test the combined app on `integration/demo-1`.
3. **Merge the first version.** After the team verifies the demo, review and merge the pull request from `integration/demo-1` into `main`.

Store API keys and credentials in environment variables. Keep local `.env` files and real credentials out of Git.
