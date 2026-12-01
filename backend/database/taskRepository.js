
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

module.exports = {
  addTask,
  getAllTasks,
  updateTask,
  deleteTask,
  getTaskById,
  updateTaskPartial
};