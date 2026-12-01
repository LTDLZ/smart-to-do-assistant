const assert = require("node:assert/strict");
const db = require("./database/db");

const {
  addTask,
  getTaskById,
  updateTaskPartial
} = require("./database/taskRepository");

async function test() {
  try {
    const id = await addTask(
      "Complete project",
      "Database integration",
      "2026-12-08",
      120,
      5
    );

    // Test retrieval by ID
    const original = await getTaskById(id);
    assert.equal(original.task_id, id);
    assert.equal(original.title, "Complete project");
    console.log("PASS: Retrieve task by ID");

    // Test nonexistent task
    assert.equal(await getTaskById(99999), null);
    console.log("PASS: Missing task returns null");

    // Test status-only update
    const updated = await updateTaskPartial(id, {
      status: "Completed"
    });

    assert.equal(updated, 1);

    const task = await getTaskById(id);

    assert.deepEqual(task, {
      ...original,
      status: "Completed"
    });

    console.log("PASS: Partial update preserves other fields");

    // Test multiple fields
    await updateTaskPartial(id, {
      title: "Updated project",
      importance: 4
    });

    const edited = await getTaskById(id);

    assert.deepEqual(edited, {
      ...task,
      title: "Updated project",
      importance: 4
    });

    console.log("PASS: Multiple fields updated");

    // Test invalid field
    await assert.rejects(
      updateTaskPartial(id, { urgency: 5 }),
      /Invalid update field/
    );

    console.log("PASS: Invalid update field rejected");

    // Test empty update
    await assert.rejects(
      updateTaskPartial(id, {}),
      /No fields provided/
    );

    console.log("PASS: Empty update rejected");

    // Test nonexistent task update
    assert.equal(
      await updateTaskPartial(99999, {
        status: "Completed"
      }),
      0
    );

    console.log("PASS: Missing task update returns zero");

    console.log("All lookup and partial update tests passed!");
  } catch (err) {
    console.error("Test failed:", err.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

test();
