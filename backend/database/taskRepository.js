
const db = require("./db");

// Function to add a new task
function addTask(title, description, dueDate, duration, importance = 3) {
  return new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO tasks
      (title, description, due_date, duration, importance)
      VALUES (?, ?, ?, ?, ?)
    `;

    db.run(
      sql,
      [title, description, dueDate, duration, importance],
      function (err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      }
    );
  });
}

function getAllTasks() {
  return new Promise((resolve, reject) => {
    const sql = "SELECT * FROM tasks ORDER BY task_id";

    db.all(sql, [], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}


// Export the function so other files can use it

// Update an existing task
function updateTask(taskId, title, description, dueDate, duration, importance, status) {
  return new Promise((resolve, reject) => {
    const sql = `
      UPDATE tasks
      SET title = ?,
          description = ?,
          due_date = ?,
          duration = ?,
          importance = ?,
          status = ?
      WHERE task_id = ?
    `;

    db.run(
      sql,
      [title, description, dueDate, duration, importance, status, taskId],
      function (err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      }
    );
  });
}


// Delete a task by its ID
function deleteTask(taskId) {
  return new Promise((resolve, reject) => {
    const sql = "DELETE FROM tasks WHERE task_id = ?";

    db.run(sql, [taskId], function (err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.changes);
      }
    });
  });
}

// Retrieve a single task by its ID
function getTaskById(taskId) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT * FROM tasks WHERE task_id = ?";

    db.get(sql, [taskId], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row || null);
      }
    });
  });
}

// Update only the fields provided
function updateTaskPartial(taskId, changes) {
  const allowedFields = [
    "title",
    "description",
    "due_date",
    "duration",
    "importance",
    "status"
  ];

  const fields = Object.keys(changes);

  if (fields.length === 0) {
    return Promise.reject(
      new Error("No fields provided for update")
    );
  }

  if (fields.some(field => !allowedFields.includes(field))) {
    return Promise.reject(
      new Error("Invalid update field")
    );
  }

  const assignments = fields
    .map(field => `${field} = ?`)
    .join(", ");

  const values = fields.map(field => changes[field]);

  return new Promise((resolve, reject) => {
    const sql = `UPDATE tasks SET ${assignments}
                 WHERE task_id = ?`;

    db.run(sql, [...values, taskId], function (err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.changes);
      }
    });
  });
}


// Execute a database statement
function runStatement(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this.changes);
    });
  });
}

// Save or replace all steps for an existing task
async function saveTaskSteps(taskId, steps) {
  if (!Number.isSafeInteger(taskId) || taskId <= 0) {
    throw new Error("Invalid task ID");
  }

  if (!Array.isArray(steps) || steps.length === 0 ||
      steps.some(step =>
        typeof step !== "string" || !step.trim()
      )) {
    throw new Error("Invalid task steps");
  }

  const cleanedSteps = steps.map(step => step.trim());

  await runStatement("BEGIN IMMEDIATE TRANSACTION");

  try {
    const task = await getTaskById(taskId);

    if (!task) {
      await runStatement("COMMIT");
      return null;
    }

    await runStatement(
      "DELETE FROM task_steps WHERE task_id = ?",
      [taskId]
    );

    for (let i = 0; i < cleanedSteps.length; i++) {
      await runStatement(
        `INSERT INTO task_steps
         (task_id, step_number, step_text)
         VALUES (?, ?, ?)`,
        [taskId, i + 1, cleanedSteps[i]]
      );
    }

    await runStatement("COMMIT");

    return cleanedSteps;

  } catch (err) {
    await runStatement("ROLLBACK");
    throw err;
  }
}

// Retrieve saved steps in their original order
function getTaskSteps(taskId) {
  if (!Number.isSafeInteger(taskId) || taskId <= 0) {
    return Promise.reject(new Error("Invalid task ID"));
  }

  return new Promise((resolve, reject) => {
    const sql = `
      SELECT task_steps.step_text
      FROM tasks
      LEFT JOIN task_steps
        ON tasks.task_id = task_steps.task_id
      WHERE tasks.task_id = ?
      ORDER BY task_steps.step_number
    `;

    db.all(sql, [taskId], (err, rows) => {
      if (err) {
        reject(err);
      } else if (rows.length === 0) {
        resolve(null);
      } else {
        resolve(
          rows
            .filter(row => row.step_text !== null)
            .map(row => row.step_text)
        );
      }
    });
  });
}

module.exports = {
  addTask,
  getAllTasks,
  updateTask,
  deleteTask,
  getTaskById,
  updateTaskPartial,
  saveTaskSteps,
  getTaskSteps
};