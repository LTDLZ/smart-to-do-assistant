const assert = require("node:assert/strict");
const db = require("./database/db");

const {
  getAllTasks,
  getTaskById,
  updateTaskPartial
} = require("./database/taskRepository");

const fs = require("node:fs");

async function test() {
  try {
    const tasks = JSON.parse(fs.readFileSync(0, "utf8"));

    for (const task of tasks) {
      await new Promise((resolve, reject) => {
        db.run(
          `INSERT INTO tasks
           (task_id, title, description, due_date,
            duration, importance, status)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            task.task_id,
            task.title,
            task.description,
            task.due_date,
            task.duration,
            task.importance,
            task.status
          ],
          err => err ? reject(err) : resolve()
        );
      });
    }

    const saved = await getAllTasks();

    assert.equal(saved.length, 30);
    console.log("PASS: All 30 tasks loaded into SQLite");

    assert.deepEqual(
      saved.map(task => task.task_id),
      Array.from({ length: 30 }, (_, i) => i + 1)
    );

    console.log("PASS: All original IDs preserved");

    for (const expected of tasks) {
      const actual = await getTaskById(expected.task_id);
      assert.deepEqual(actual, expected);
    }

    console.log("PASS: All task attributes preserved");

    const original = await getTaskById(21);

    await updateTaskPartial(21, {
      status: "In Progress"
    });

    assert.deepEqual(await getTaskById(21), {
      ...original,
      status: "In Progress"
    });

    console.log("PASS: Partial update works with dataset");
    console.log("All dataset tests passed successfully!");
  } catch (err) {
    console.error("Dataset test failed:", err.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

test();
