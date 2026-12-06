CREATE TABLE IF NOT EXISTS tasks (
    task_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT,
    duration INTEGER,
    importance INTEGER NOT NULL DEFAULT 3
        CHECK (importance BETWEEN 1 AND 5),
    status TEXT NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'In Progress', 'Completed'))
);

CREATE TABLE IF NOT EXISTS task_steps (
    step_id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    step_number INTEGER NOT NULL
        CHECK (step_number >= 1),
    step_text TEXT NOT NULL
        CHECK (length(trim(step_text)) > 0),
    FOREIGN KEY (task_id) REFERENCES tasks(task_id)
        ON DELETE CASCADE,
    UNIQUE (task_id, step_number)
);
