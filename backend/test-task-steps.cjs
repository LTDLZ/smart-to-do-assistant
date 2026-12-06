const assert = require("node:assert/strict");

// Always use a temporary in-memory database for these tests
process.env.DB_FILE = ":memory:";

const db = require("./database/db");
const repo = require("./database/taskRepository");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this.changes);
    });
  });
}

async function test() {

  const taskId = await repo.addTask(
    "Prepare presentation", null, null, 60, 5
  );

  const secondTaskId = await repo.addTask(
    "Study French", null, null, 30, 3
  );

  const originalTask = await repo.getTaskById(taskId);

  // Test 1: Task without saved steps
  assert.deepEqual(
    await repo.getTaskSteps(taskId), []
  );
  console.log("PASS: New task has no saved steps");

  // Test 2: Save steps
  const steps = [
    "Research the topic",
    "Prepare slides",
    "Practice presentation"
  ];

  assert.deepEqual(
    await repo.saveTaskSteps(taskId, steps), steps
  );
  console.log("PASS: Steps saved successfully");

  // Test 3: Retrieve steps in order
  assert.deepEqual(
    await repo.getTaskSteps(taskId), steps
  );
  console.log("PASS: Steps retrieved in correct order");

  // Test 4: Replace previously saved steps
  const newSteps = [
    "Review slides",
    "Practice speaking"
  ];

  await repo.saveTaskSteps(taskId, newSteps);

  assert.deepEqual(
    await repo.getTaskSteps(taskId), newSteps
  );
  console.log("PASS: Old steps replaced without duplicates");

  // Test 5: Steps belonging to different tasks
  await repo.saveTaskSteps(secondTaskId, [
    "Review vocabulary"
  ]);

  assert.deepEqual(
    await repo.getTaskSteps(secondTaskId),
    ["Review vocabulary"]
  );

  assert.deepEqual(
    await repo.getTaskSteps(taskId), newSteps
  );
  console.log("PASS: Steps isolated by task");

  // Test 6: Original task remains unchanged
  assert.deepEqual(
    await repo.getTaskById(taskId), originalTask
  );
  console.log("PASS: Original task remains unchanged");

  // Test 7: Nonexistent task
  assert.equal(
    await repo.getTaskSteps(9999), null
  );

  assert.equal(
    await repo.saveTaskSteps(9999, ["Test"]), null
  );
  console.log("PASS: Nonexistent tasks handled correctly");

  // Test 8: Invalid steps rejected
  for (const invalid of [
    [], null, "Invalid", [123], ["   "]
  ]) {
    await assert.rejects(
      repo.saveTaskSteps(taskId, invalid),
      /Invalid task steps/
    );
  }
  console.log("PASS: Invalid steps rejected");

  // Test 9: Invalid task IDs rejected
  for (const invalidId of [0, -1, 1.5, "abc"]) {
    await assert.rejects(
      repo.saveTaskSteps(invalidId, ["Test"]),
      /Invalid task ID/
    );

    await assert.rejects(
      repo.getTaskSteps(invalidId),
      /Invalid task ID/
    );
  }
  console.log("PASS: Invalid task IDs rejected");

  // Test 10: Transaction rollback
  // Force an error during insertion
  await run(`
    CREATE TRIGGER force_step_failure
    BEFORE INSERT ON task_steps
    WHEN NEW.step_text = 'Force rollback'
    BEGIN
      SELECT RAISE(ABORT, 'Forced test failure');
    END;
  `);

  await assert.rejects(
    repo.saveTaskSteps(taskId, [
      "Temporary step",
      "Force rollback"
    ]),
    /Forced test failure/
  );

  assert.deepEqual(
    await repo.getTaskSteps(taskId), newSteps
  );

  await run("DROP TRIGGER force_step_failure");

  console.log("PASS: Failed save preserves previous steps");

  // Test 11: Cascade deletion
  await repo.deleteTask(taskId);

  assert.equal(
    await repo.getTaskSteps(taskId), null
  );

  const remaining = await run(
    "DELETE FROM task_steps WHERE task_id = ?",
    [taskId]
  );

  assert.equal(remaining, 0);

  assert.deepEqual(
    await repo.getTaskSteps(secondTaskId),
    ["Review vocabulary"]
  );

  console.log("PASS: Deleting a task removes only its steps");

  console.log("\nAll 11 task steps checks passed.");
}

test()
  .catch(err => {
    console.error("TEST FAILED:", err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
