const taskList = document.querySelector("#task-list");
const cardTemplate = document.querySelector("#task-card-template");
const taskMessage = document.querySelector("#task-message");
const refreshButton = document.querySelector("#refresh-tasks");
const retryButton = document.querySelector("#retry-tasks");
const statusButtons = [...document.querySelectorAll("[data-status-filter]")];
const selectedStatuses = new Set(statusButtons.map((button) => button.dataset.statusFilter));
const tasksPage = document.querySelector("#tasks-page");
const overviewPage = document.querySelector("#overview-page");
const newTaskPage = document.querySelector("#new-task-page");
const newTaskForm = document.querySelector("#new-task-form");
const cancelNewTask = document.querySelector("#cancel-new-task");
const createTaskButton = document.querySelector("#create-task");
const detailPage = document.querySelector("#detail-page");
const detailHeading = document.querySelector("#detail-heading");
const detailContent = document.querySelector("#detail-content");
const detailMessage = document.querySelector("#detail-message");
const stepsCard = document.querySelector(".steps-card");
const stepsList = document.querySelector("#suggested-steps");
const stepsMessage = document.querySelector("#steps-message");
const generateStepsButton = document.querySelector("#generate-steps");
const navLinks = document.querySelectorAll(".bottom-nav a");
const breakdowns = new Map();
let allTasks = null;
let detailTask = null;
const actionLabels = new Map([
  ["Pending", "Start"],
  ["In Progress", "Done"],
  ["Completed", "Delete"],
]);
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function renderRating(container, level) {
  container.dataset.level = level ?? "unknown";
  const segments = document.createElement("span");
  segments.className = "rating-segments";
  segments.setAttribute("aria-hidden", "true");

  for (let segment = 1; segment <= 5; segment += 1) {
    const cell = document.createElement("span");
    if (segment <= level) cell.className = "filled";
    segments.append(cell);
  }

  const value = document.createElement("span");
  value.textContent = level == null ? "Not rated" : `${level}/5`;
  container.replaceChildren(segments, value);
}

function setCardExpanded(card, expanded) {
  const toggle = card.querySelector(".task-toggle");
  const title = card.querySelector(".task-title").textContent;
  card.classList.toggle("is-expanded", expanded);
  card.querySelector(".task-body").hidden = !expanded;
  card.querySelector(".quick-status-action").hidden = expanded;
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.setAttribute("aria-label", `${expanded ? "Collapse" : "Expand"} ${title}`);
}

function renderTaskFields(container, task) {
  const field = (name) => container.querySelector(`[data-field="${name}"]`);

  field("title").textContent = task.title;
  field("status").textContent = task.status;
  field("description").textContent = task.description ?? "";
  field("description").hidden = !task.description;
  field("duration").textContent = task.duration == null ? "Not estimated" : `${task.duration} min`;

  const due = field("due");
  const dueDate = task.due_date ? new Date(`${task.due_date}T00:00:00Z`) : null;
  if (dueDate && !Number.isNaN(dueDate.valueOf())) {
    const date = document.createElement("time");
    date.dateTime = task.due_date;
    date.textContent = dateFormat.format(dueDate);
    due.replaceChildren(date);
  } else {
    due.textContent = "No due date";
  }

  renderRating(field("urgency"), task.urgency);
  renderRating(field("importance"), task.importance);
}

function renderTask(task, index) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  renderTaskFields(card, task);
  card.querySelector("[data-field=title]").href = `#task/${task.task_id}`;

  const dot = card.querySelector(".urgency-dot");
  const urgencyLabel = task.urgency == null ? "Urgency not rated" : `Urgency ${task.urgency} out of 5`;
  dot.dataset.level = task.urgency ?? "unknown";
  dot.setAttribute("role", "img");
  dot.setAttribute("aria-label", urgencyLabel);
  dot.title = urgencyLabel;

  const label = actionLabels.get(task.status) ?? "Update";
  for (const action of card.querySelectorAll(".status-action")) {
    action.textContent = label;
    action.setAttribute("aria-label", `${label} ${task.title}`);
  }

  const detailsId = `task-details-${index}`;
  card.querySelector(".task-body").id = detailsId;
  const toggle = card.querySelector(".task-toggle");
  toggle.setAttribute("aria-controls", detailsId);
  toggle.addEventListener("click", () => {
    const expanded = card.classList.contains("is-expanded");
    const current = taskList.querySelector(".is-expanded");
    if (current && current !== card) setCardExpanded(current, false);
    setCardExpanded(card, !expanded);
  });
  setCardExpanded(card, index === 0);
  return card;
}

function updateStatusCounts() {
  for (const button of statusButtons) {
    const count = allTasks.filter((task) => task.status === button.dataset.statusFilter).length;
    button.querySelector("span").textContent = `(${count})`;
  }
}

function renderFilteredTasks() {
  if (allTasks === null) return;

  const visible = allTasks.filter((task) => selectedStatuses.has(task.status));
  taskList.replaceChildren(...visible.map(renderTask));

  if (selectedStatuses.size === 0) {
    taskMessage.textContent = "Select a status to see tasks.";
  } else if (allTasks.length === 0) {
    taskMessage.textContent = "No tasks yet.";
  } else {
    taskMessage.textContent = visible.length === 0 ? "No tasks match the selected statuses." : "";
  }
}

async function loadTasks() {
  allTasks = null;
  refreshButton.disabled = true;
  retryButton.hidden = true;
  taskList.setAttribute("aria-busy", "true");
  taskList.replaceChildren();
  taskMessage.textContent = "Loading tasks…";

  try {
    const tasks = await getTasks();
    if (!Array.isArray(tasks)) throw new TypeError("Expected a task array");

    allTasks = tasks;
    updateStatusCounts();
    renderFilteredTasks();
  } catch {
    allTasks = null;
    taskMessage.textContent = "Couldn’t load tasks.";
    retryButton.hidden = false;
  } finally {
    taskList.setAttribute("aria-busy", "false");
    refreshButton.disabled = false;
    if (!detailPage.hidden) showPage();
  }
}

function renderSteps(taskId) {
  const state = breakdowns.get(taskId);
  const steps = state?.steps ?? [];
  const items = steps.map((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    return item;
  });
  stepsList.replaceChildren(...items);
  stepsList.hidden = steps.length === 0;

  let message = "";
  if (state?.loading) message = "Generating steps…";
  else if (state?.failed) message = "Couldn’t generate steps. Try again.";
  else if (isTaskPreview && steps.length) message = "Sample steps for this preview.";
  stepsMessage.textContent = message;
  stepsMessage.hidden = !message;
  stepsCard.setAttribute("aria-busy", String(Boolean(state?.loading)));
  generateStepsButton.disabled = Boolean(state?.loading);
  generateStepsButton.textContent = state?.failed ? "Try Again" : "Generate Steps";
}

function renderTaskDetail() {
  const taskId = Number(window.location.hash.slice("#task/".length));
  detailTask = allTasks?.find((task) => task.task_id === taskId) ?? null;
  detailContent.hidden = !detailTask;
  detailMessage.hidden = Boolean(detailTask);

  if (!detailTask) {
    detailHeading.textContent = "Task Details";
    detailMessage.textContent = allTasks
      ? "Task not found."
      : (retryButton.hidden ? "Loading task…" : "Couldn’t load this task. Return to Task List to retry.");
    return;
  }

  renderTaskFields(detailPage, detailTask);
  renderSteps(taskId);
}

function getPage(hash) {
  if (hash === "#overview") return overviewPage;
  if (hash === "#new-task") return newTaskPage;
  if (/^#task\/[1-9]\d*$/.test(hash)) return detailPage;
  return tasksPage;
}

function showPage(focusHeading = false) {
  const page = getPage(window.location.hash);
  for (const section of [tasksPage, overviewPage, newTaskPage, detailPage]) {
    section.hidden = section !== page;
  }

  const activePage = page === detailPage ? tasksPage : page;
  for (const link of navLinks) {
    if (getPage(link.hash) === activePage) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  if (page === detailPage) renderTaskDetail();
  const heading = page.querySelector("h1");
  document.title = `${heading.textContent} | Smart To-Do Assistant`;
  if (focusHeading) heading.focus({ preventScroll: true });
}

for (const button of statusButtons) {
  button.addEventListener("click", () => {
    const status = button.dataset.statusFilter;
    if (selectedStatuses.has(status)) selectedStatuses.delete(status);
    else selectedStatuses.add(status);
    button.setAttribute("aria-pressed", String(selectedStatuses.has(status)));
    renderFilteredTasks();
  });
}

window.addEventListener("hashchange", (event) => {
  if (window.location.hash === "#new-task") {
    const previousHash = new URL(event.oldURL).hash;
    cancelNewTask.href = getPage(previousHash) === tasksPage ? "#tasks" : previousHash;
  }
  window.scrollTo(0, 0);
  showPage(true);
});

generateStepsButton.addEventListener("click", async () => {
  if (!detailTask) return;
  const task = detailTask;
  const taskId = task.task_id;
  const previous = breakdowns.get(taskId);
  if (previous?.loading) return;

  const state = { loading: true, steps: previous?.steps ?? [] };
  breakdowns.set(taskId, state);
  renderSteps(taskId);
  try {
    state.steps = await getTaskSteps(task);
  } catch {
    state.failed = true;
  } finally {
    state.loading = false;
    if (!detailPage.hidden && detailTask?.task_id === taskId) renderSteps(taskId);
  }
});

createTaskButton.disabled = !isTaskPreview;
document.querySelector("#create-task-note").textContent = isTaskPreview
  ? "Preview only. New tasks last until you reload this page."
  : "Task creation will be available once saving is connected.";
const newTaskTitle = newTaskForm.elements.namedItem("title");
newTaskTitle.addEventListener("input", () => newTaskTitle.setCustomValidity(""));
cancelNewTask.addEventListener("click", () => newTaskForm.reset());

newTaskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!isTaskPreview) return;
  const fields = new FormData(newTaskForm);
  const title = String(fields.get("title")).trim();
  if (!title) {
    newTaskTitle.setCustomValidity("Enter a task title.");
    newTaskTitle.reportValidity();
    return;
  }
  const task = createPreviewTask({
    title,
    description: String(fields.get("description")).trim(),
    due_date: fields.get("due_date") || null,
    duration: fields.get("duration") ? Number(fields.get("duration")) : null,
    importance: Number(fields.get("importance")),
  });
  if (allTasks) {
    allTasks = getPreviewTasks();
    updateStatusCounts();
    renderFilteredTasks();
  }
  newTaskForm.reset();
  window.location.hash = `#task/${task.task_id}`;
});

showPage();

refreshButton.addEventListener("click", loadTasks);
retryButton.addEventListener("click", async () => {
  await loadTasks();
  if (document.activeElement === document.body) {
    (retryButton.hidden ? refreshButton : retryButton).focus();
  }
});
loadTasks();
