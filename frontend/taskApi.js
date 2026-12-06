const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const isTaskPreview = window.location.protocol === "file:"
  || (isLoopback && new URLSearchParams(window.location.search).get("preview") === "1");
// Snapshot of Elina's Checkpoint 2 CSV for the standalone frontend preview.
// Task Reminders for Education and Professionals (Srinivasmec26, CC BY-NC 4.0).
// https://huggingface.co/datasets/Srinivasmec26/Task-Reminders-for-Education-and-Professionals
const sampleTasks = [
  { task_id: 1, title: "Analyze narrative techniques in Satyajit Ray and Raj Kapoor films", due_date: "2027-01-09", importance: 3 },
  { task_id: 2, title: "Report on aspirin synthesis experiment", due_date: "2026-12-05", importance: 5 },
  { task_id: 3, title: "Prepare IIT JEE coordinate geometry and calculus", due_date: "2026-12-29", importance: 5 },
  { task_id: 4, title: "Predict monsoon rainfall with machine learning", due_date: "2026-12-22", importance: 5 },
  { task_id: 5, title: "Present privacy-preserving AI under GDPR", due_date: "2026-12-19", importance: 5 },
  { task_id: 6, title: "Learn German for engineering exchange", due_date: "2026-12-19", importance: 3 },
  { task_id: 7, title: "Build Arduino robot using sensors", due_date: "2026-12-07", importance: 5 },
  { task_id: 8, title: "Study Korean language and K-pop influence", due_date: "2026-12-22", importance: 1 },
  { task_id: 9, title: "Compare Germany's Energiewende and French nuclear strategy (12+ pages)", due_date: "2026-12-22", importance: 5 },
  { task_id: 10, title: "Investigate digital payments in Indian banking", due_date: "2027-01-10", importance: 3 },
  { task_id: 11, title: "Research rural Rajasthan microfinance", due_date: "2026-12-10", importance: 5 },
  { task_id: 12, title: "Prepare Bharatanatyam festival performance", due_date: "2026-12-25", importance: 3 },
  { task_id: 13, title: "Study Indian constitutional rights and directive principles", due_date: "2026-12-30", importance: 5 },
  { task_id: 14, title: "Analyze IPL player performance using machine learning", due_date: "2026-12-22", importance: 3 },
  { task_id: 15, title: "Investigate Ganga river pollution", due_date: "2026-12-20", importance: 5 },
  { task_id: 16, title: "Develop smart-grid implementation project", due_date: "2026-12-07", importance: 5 },
  { task_id: 17, title: "Research Belgian chocolate and Indian cocoa potential", due_date: "2027-01-19", importance: 1 },
  { task_id: 18, title: "Investigate rice genome sequencing", due_date: "2027-01-04", importance: 5 },
  { task_id: 19, title: "Optimize traffic using machine learning", due_date: "2026-11-29", importance: 5 },
  { task_id: 20, title: "Prepare Sanskrit grammar and translation exam", due_date: "2026-12-26", importance: 3 },
  { task_id: 21, title: "Present engineering behind Taj Mahal architecture", due_date: "2026-12-07", importance: 3 },
  { task_id: 22, title: "Present spice trade's historical economic impact", due_date: "2026-12-05", importance: 3 },
  { task_id: 23, title: "Study Indian textiles and traditional weaving", due_date: "2027-01-06", importance: 3 },
  { task_id: 24, title: "Research climate impacts on Indian coasts", due_date: "2026-12-25", importance: 5 },
  { task_id: 25, title: "Study Kaizen in Indian manufacturing", due_date: "2027-01-23", importance: 3 },
  { task_id: 26, title: "Compare Romanian and Indian folk music", due_date: "2026-12-16", importance: 1 },
  { task_id: 27, title: "Mine social media sentiment", due_date: "2027-01-08", importance: 5 },
  { task_id: 28, title: "Develop blockchain supply chain project", due_date: "2026-12-14", importance: 5 },
  { task_id: 29, title: "Design sustainable urban planning project", due_date: "2026-12-11", importance: 5 },
  { task_id: 30, title: "Protect financial data through cybersecurity project", due_date: "2026-12-31", importance: 5 },
].map((task) => ({
  ...task,
  description: null,
  duration: null,
  status: "Pending",
}));
let nextPreviewTaskId = sampleTasks.at(-1).task_id + 1;

function previewUrgencyFor(dueDate, today) {
  if (!dueDate) return 1;

  const due = new Date(`${dueDate}T00:00:00`);
  const days = Math.round((due - today) / 86_400_000);

  if (days <= 0) return 5;
  if (days <= 2) return 4;
  if (days <= 5) return 3;
  if (days <= 10) return 2;
  return 1;
}

// Match the ordering of GET /api/tasks for the standalone preview.
function comparePreviewTasks(a, b) {
  if (a.urgency !== b.urgency) return b.urgency - a.urgency;
  if (a.due_date !== b.due_date) {
    if (a.due_date === null) return 1;
    if (b.due_date === null) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  }
  return b.importance - a.importance || a.task_id - b.task_id;
}

function getPreviewTasks() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return sampleTasks.map((task) => ({
    ...task,
    urgency: previewUrgencyFor(task.due_date, today),
  })).sort(comparePreviewTasks);
}

async function getTasks() {
  // Keep the standalone preview available when index.html is opened from disk.
  if (isTaskPreview) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return getPreviewTasks();
  }

  const response = await fetch("/api/tasks", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Task request failed with HTTP ${response.status}`);
  }
  return response.json();
}

async function sendTaskWrite(path, method, fields) {
  const request = { method };
  if (fields !== undefined) {
    request.headers = { "Content-Type": "application/json" };
    request.body = JSON.stringify(fields);
  }

  const response = await fetch(path, request);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = response.status < 500 && typeof body?.error === "string"
      ? body.error
      : `The server could not save the change (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (response.status !== 204) return response.json();
}

async function createTask(fields) {
  if (!isTaskPreview) return sendTaskWrite("/api/tasks", "POST", fields);

  const task = { ...fields, task_id: nextPreviewTaskId++, status: "Pending" };
  sampleTasks.push(task);
  return getPreviewTasks().find((item) => item.task_id === task.task_id);
}

async function updateTask(taskId, fields) {
  if (!isTaskPreview) return sendTaskWrite(`/api/tasks/${taskId}`, "PATCH", fields);

  const task = sampleTasks.find((item) => item.task_id === taskId);
  if (!task) throw new Error("Task not found.");
  Object.assign(task, fields);
  return getPreviewTasks().find((item) => item.task_id === taskId);
}

async function deleteTask(taskId) {
  if (!isTaskPreview) return sendTaskWrite(`/api/tasks/${taskId}`, "DELETE");

  const index = sampleTasks.findIndex((task) => task.task_id === taskId);
  if (index < 0) throw new Error("Task not found.");
  sampleTasks.splice(index, 1);
}

async function getTaskSteps(task) {
  if (isTaskPreview) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    if (task.task_id === 21) {
      return [
        "Look up the main architectural features of the Taj Mahal.",
        "Find out how the dome was built and what supports it.",
        "Make slides with a labeled diagram of the dome.",
      ];
    }
    return [
      `Identify what you need to finish “${task.title}.”`,
      "Gather the materials or information you need.",
      "Complete the work and check it against the task requirements.",
    ];
  }

  const response = await fetch(`/api/tasks/${encodeURIComponent(task.task_id)}/breakdown`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(`Task breakdown request failed with HTTP ${response.status}`);
  }

  const steps = readTaskSteps(task.task_id, await response.json());
  if (steps.length === 0) throw new TypeError("Expected generated steps for this task");
  return steps;
}

function readTaskSteps(taskId, result) {
  if (result?.task_id !== taskId || !Array.isArray(result.steps)
    || !result.steps.every((step) => typeof step === "string" && step.trim())) {
    throw new TypeError("Expected a list of steps for this task");
  }
  return result.steps;
}

async function getSavedTaskSteps(taskId) {
  const response = await fetch(`/api/tasks/${taskId}/steps`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Saved steps request failed with HTTP ${response.status}`);
  return readTaskSteps(taskId, await response.json());
}

async function saveTaskSteps(taskId, steps) {
  const result = await sendTaskWrite(`/api/tasks/${taskId}/steps`, "PUT", { steps });
  const saved = readTaskSteps(taskId, result);
  if (saved.length === 0) throw new TypeError("Expected saved steps for this task");
  return saved;
}
