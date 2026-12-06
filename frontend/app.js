const taskList = document.querySelector("#task-list");
const cardTemplate = document.querySelector("#task-card-template");
const taskMessage = document.querySelector("#task-message");
const refreshButton = document.querySelector("#refresh-tasks");
const retryButton = document.querySelector("#retry-tasks");
const statusButtons = [...document.querySelectorAll("[data-status-filter]")];
const selectedStatuses = new Set(statusButtons.map((button) => button.dataset.statusFilter));
const tasksPage = document.querySelector("#tasks-page");
const overviewPage = document.querySelector("#overview-page");
const renderTaskOverview = createTaskOverview(overviewPage);
const newTaskPage = document.querySelector("#new-task-page");
const newTaskForm = document.querySelector("#new-task-form");
const cancelNewTask = document.querySelector("#cancel-new-task");
const createTaskButton = document.querySelector("#create-task");
const editorHeading = document.querySelector("#new-task-heading");
const editorUnavailable = document.querySelector("#editor-unavailable");
const editorFeedback = document.querySelector("#editor-feedback");
const listFeedback = document.querySelector("#list-action-feedback");
const detailPage = document.querySelector("#detail-page");
const detailHeading = document.querySelector("#detail-heading");
const detailContent = document.querySelector("#detail-content");
const detailMessage = document.querySelector("#detail-message");
const detailFeedback = document.querySelector("#detail-action-feedback");
const deleteDialog = document.querySelector("#delete-dialog");
const deleteDescription = document.querySelector("#delete-description");
const stepsTemplate = document.querySelector("#task-steps-template");
const navLinks = [...document.querySelectorAll(".bottom-nav a")];
const breakdowns = new Map();
let allTasks = null;
let detailTask = null;
let loadingTasks = false;
let savingTask = false;
let editorRoute = null;
let pendingDelete = null;
let pageTransition = null;
const taskActions = new Map([
  ["Pending", { label: "Start", nextStatus: "In Progress" }],
  ["In Progress", { label: "Done", nextStatus: "Completed" }],
  ["Completed", { label: "Delete", nextStatus: null }],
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
  const body = card.querySelector(".task-body");
  const title = card.querySelector(".task-title").textContent;
  if (!expanded && body.contains(document.activeElement)) toggle.focus({ preventScroll: true });
  card.classList.toggle("is-expanded", expanded);
  body.inert = !expanded;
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

function renderTaskActions(container, task, feedback) {
  const action = taskActions.get(task.status);
  container.querySelector(".edit-task-link").href = `#task/${task.task_id}/edit`;
  for (const button of container.querySelectorAll(".status-action")) {
    button.hidden = !action;
    if (!action) continue;
    button.disabled = loadingTasks || savingTask;
    button.textContent = action.label;
    button.setAttribute("aria-label", `${action.label} ${task.title}`);
    button.classList.toggle("danger-action", action.nextStatus === null);
    button.onclick = () => {
      if (loadingTasks || savingTask) return;
      if (action.nextStatus !== null) {
        changeTaskStatus(task, action.nextStatus, feedback);
        return;
      }

      pendingDelete = { task, feedback };
      deleteDescription.textContent = `“${task.title}” will be removed from the task list.`;
      deleteDialog.returnValue = "";
      deleteDialog.showModal();
    };
  }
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

  renderTaskActions(card, task, listFeedback);
  mountSteps(card.querySelector(".task-steps"), task);

  const detailsId = `task-details-${index}`;
  card.querySelector(".task-body").id = detailsId;
  const toggle = card.querySelector(".task-toggle");
  toggle.setAttribute("aria-controls", detailsId);
  toggle.addEventListener("click", () => {
    const expanded = card.classList.contains("is-expanded");
    const current = taskList.querySelector(".is-expanded");
    if (current && current !== card) setCardExpanded(current, false);
    setCardExpanded(card, !expanded);
    if (!expanded) loadSavedSteps(task.task_id);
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
  if (!tasksPage.hidden) loadExpandedCardSteps();

  if (!retryButton.hidden) return;
  if (selectedStatuses.size === 0) {
    taskMessage.textContent = "Select a status to see tasks.";
  } else if (allTasks.length === 0) {
    taskMessage.textContent = "No tasks yet.";
  } else {
    taskMessage.textContent = visible.length === 0 ? "No tasks match the selected statuses." : "";
  }
}

async function loadTasks({ afterSave = false } = {}) {
  if (loadingTasks) return false;
  loadingTasks = true;
  syncTaskControls();
  retryButton.hidden = true;
  taskList.setAttribute("aria-busy", "true");
  taskMessage.textContent = allTasks === null ? "Loading tasks…" : "Refreshing tasks…";

  try {
    const tasks = await getTasks();
    if (!Array.isArray(tasks)) throw new TypeError("Expected a task array");

    allTasks = tasks;
    updateStatusCounts();
    renderFilteredTasks();
    return true;
  } catch {
    if (afterSave) taskMessage.textContent = "Task saved, but the list couldn’t refresh.";
    else if (allTasks === null) taskMessage.textContent = "Couldn’t load tasks.";
    else taskMessage.textContent = "Couldn’t refresh tasks. Showing the current list.";
    retryButton.hidden = false;
    return false;
  } finally {
    taskList.setAttribute("aria-busy", "false");
    loadingTasks = false;
    syncTaskControls();
    if (!detailPage.hidden || !newTaskPage.hidden || !overviewPage.hidden) showPage();
  }
}

function syncTaskControls() {
  const busy = loadingTasks || savingTask;
  for (const button of document.querySelectorAll(".status-action")) button.disabled = busy;
  for (const field of newTaskForm.querySelectorAll("input, textarea, select")) field.disabled = savingTask;
  refreshButton.disabled = busy;
  retryButton.disabled = busy;
  createTaskButton.disabled = busy;
  newTaskForm.setAttribute("aria-busy", String(savingTask));
}

function applyTaskChange(taskId, savedTask) {
  if (!allTasks) return;
  const index = allTasks.findIndex((task) => task.task_id === taskId);
  if (index < 0) return;
  if (savedTask) allTasks[index] = savedTask;
  else allTasks.splice(index, 1);
  updateStatusCounts();
  renderFilteredTasks();
  if (savedTask && !detailPage.hidden && detailTask?.task_id === taskId) renderTaskDetail();
  if (!overviewPage.hidden) renderTaskOverview(allTasks);
}

async function reconcileSavedTask(previousTask, savedTask) {
  if (previousTask && previousTask.due_date === savedTask.due_date
    && previousTask.importance === savedTask.importance && previousTask.urgency === savedTask.urgency) {
    applyTaskChange(savedTask.task_id, savedTask);
    return true;
  }

  // Insertions and changed ranking fields need a fresh server-ordered list.
  return loadTasks({ afterSave: true });
}

async function changeTaskStatus(task, status, feedback) {
  const originHash = window.location.hash;
  savingTask = true;
  syncTaskControls();
  feedback.textContent = "Saving…";
  try {
    const saved = await updateTask(task.task_id, { status });
    const synced = await reconcileSavedTask(task, saved);
    if (window.location.hash === originHash) {
      if (synced) feedback.textContent = `Task marked ${status.toLowerCase()}.`;
      else if (feedback === detailFeedback) feedback.textContent = "Status saved. Return to Task List to retry refreshing.";
      else feedback.textContent = "";
    }
  } catch (error) {
    if (window.location.hash === originHash) feedback.textContent = error.message;
  } finally {
    savingTask = false;
    syncTaskControls();
  }
}

deleteDialog.addEventListener("close", async () => {
  const selection = pendingDelete;
  pendingDelete = null;
  if (deleteDialog.returnValue !== "delete" || !selection || loadingTasks || savingTask) return;

  const { task, feedback } = selection;
  const originHash = window.location.hash;
  savingTask = true;
  syncTaskControls();
  feedback.textContent = "Deleting…";
  try {
    await deleteTask(task.task_id);
    breakdowns.delete(task.task_id);
    applyTaskChange(task.task_id);
    if (window.location.hash === `#task/${task.task_id}`) window.location.hash = "#tasks";
    listFeedback.textContent = "Task deleted.";
  } catch (error) {
    if (window.location.hash === originHash) feedback.textContent = error.message;
  } finally {
    savingTask = false;
    syncTaskControls();
  }
});

function previewStepsKey(task) {
  return "smart-to-do-assistant:steps:" + JSON.stringify([task.task_id, task.title, task.description ?? null]);
}

function loadExpandedCardSteps() {
  const panel = taskList.querySelector(".is-expanded .steps-card");
  if (panel) loadSavedSteps(Number(panel.dataset.taskId));
}

async function loadSavedSteps(taskId) {
  if (isTaskPreview) return;
  const state = breakdowns.get(taskId) ?? { steps: [] };
  if (state.loaded || state.busy) return;

  state.busy = "reading";
  state.error = null;
  breakdowns.set(taskId, state);
  renderTaskStepPanels(taskId);
  try {
    state.steps = await getSavedTaskSteps(taskId);
    state.loaded = true;
    state.saved = state.steps.length > 0;
  } catch {
    state.error = "read";
  } finally {
    state.busy = null;
    renderTaskStepPanels(taskId);
  }
}

function mountSteps(host, task) {
  const taskId = task.task_id;
  if (isTaskPreview && !breakdowns.has(taskId)) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(previewStepsKey(task)));
      if (Array.isArray(saved) && saved.length && saved.every((step) => typeof step === "string" && step.trim())) {
        breakdowns.set(taskId, { steps: saved, saved: true });
      }
    } catch {
      // Preview generation still works when browser storage is unavailable.
    }
  }

  const panel = stepsTemplate.content.firstElementChild.cloneNode(true);
  panel.dataset.taskId = taskId;
  panel.querySelector(".generate-steps").addEventListener("click", () => {
    if (breakdowns.get(taskId)?.error === "read") loadSavedSteps(taskId);
    else generateSteps(task);
  });
  panel.querySelector(".save-steps").addEventListener("click", () => saveBreakdown(task));
  host.replaceChildren(panel);
  renderSteps(panel, breakdowns.get(taskId));
}

async function saveBreakdown(task) {
  const taskId = task.task_id;
  const state = breakdowns.get(taskId);
  if (!state?.steps.length || state.busy || state.saved) return;

  state.busy = "saving";
  state.error = null;
  renderTaskStepPanels(taskId);
  try {
    if (isTaskPreview) {
      window.localStorage.setItem(previewStepsKey(task), JSON.stringify(state.steps));
    } else {
      state.steps = await saveTaskSteps(taskId, state.steps);
    }
    state.saved = true;
  } catch {
    state.error = "save";
  } finally {
    state.busy = null;
    renderTaskStepPanels(taskId);
  }
}

function renderTaskStepPanels(taskId) {
  for (const panel of document.querySelectorAll(`.steps-card[data-task-id="${taskId}"]`)) {
    renderSteps(panel, breakdowns.get(taskId));
  }
}

function renderSteps(panel, state) {
  const steps = state?.steps ?? [];
  const stepsList = panel.querySelector("ol");
  const items = steps.map((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    return item;
  });
  stepsList.replaceChildren(...items);
  stepsList.hidden = steps.length === 0;

  let message = "";
  if (state?.busy === "reading") message = "Loading saved steps…";
  else if (state?.busy === "generating") message = "Generating steps…";
  else if (state?.busy === "saving") message = "Saving steps…";
  else if (state?.error === "read") message = "Couldn’t load saved steps. Try again.";
  else if (state?.error === "generate") message = "Couldn’t generate steps. Try again.";
  else if (state?.error === "save") message = "Couldn’t save steps. Try again.";
  else if (state?.saved) message = isTaskPreview ? "Saved in this browser." : "Steps saved.";
  else if (steps.length) message = isTaskPreview ? "Sample steps ready to save." : "Unsaved steps.";
  panel.querySelector(".task-message").textContent = message;
  panel.setAttribute("aria-busy", String(Boolean(state?.busy)));
  const generateStepsButton = panel.querySelector(".generate-steps");
  generateStepsButton.disabled = Boolean(state?.busy);
  generateStepsButton.textContent = ["read", "generate"].includes(state?.error) ? "Try Again" : "Generate Steps";
  const saveStepsButton = panel.querySelector(".save-steps");
  saveStepsButton.hidden = false;
  saveStepsButton.disabled = !steps.length || Boolean(state?.busy || state?.saved);
}

function renderTaskDetail() {
  const taskId = Number(window.location.hash.slice("#task/".length));
  detailTask = allTasks?.find((task) => task.task_id === taskId) ?? null;
  detailContent.hidden = !detailTask;
  detailMessage.hidden = Boolean(detailTask);

  if (!detailTask) {
    detailContent.querySelector(".task-steps").replaceChildren();
    detailHeading.textContent = "Task Details";
    detailMessage.textContent = allTasks
      ? "Task not found."
      : (retryButton.hidden ? "Loading task…" : "Couldn’t load this task. Return to Task List to retry.");
    return;
  }

  renderTaskFields(detailPage, detailTask);
  renderTaskActions(detailContent, detailTask, detailFeedback);
  mountSteps(detailContent.querySelector(".task-steps"), detailTask);
  loadSavedSteps(taskId);
}

function renderTaskEditor() {
  const hash = window.location.hash;
  const editing = hash.endsWith("/edit");
  const id = editing ? Number(hash.split("/")[1]) : null;
  const task = allTasks?.find((item) => item.task_id === id);
  editorHeading.textContent = editing ? "Edit Task" : "New Task";
  editorHeading.classList.toggle("is-centered", !editing);
  cancelNewTask.hidden = !editing;
  if (editing) cancelNewTask.href = `#task/${id}`;
  newTaskForm.hidden = editing && !task;
  if (newTaskForm.hidden) {
    if (allTasks) editorUnavailable.textContent = "Task not found.";
    else editorUnavailable.textContent = retryButton.hidden ? "Loading task…" : "Couldn’t load the task.";
    return;
  }
  editorUnavailable.textContent = "";
  if (editorRoute === hash) return;

  editorRoute = hash;
  newTaskForm.reset();
  newTaskForm.elements.namedItem("title").setCustomValidity("");
  editorFeedback.textContent = "";
  createTaskButton.textContent = editing ? "Save Changes" : "Create Task";
  if (!task) return;

  for (const name of ["title", "description", "due_date", "duration", "importance"]) {
    newTaskForm.elements.namedItem(name).value = task[name] ?? "";
  }
}

function getPage(hash) {
  if (hash === "#overview") return overviewPage;
  if (hash === "#new-task" || /^#task\/[1-9]\d*\/edit$/.test(hash)) return newTaskPage;
  if (/^#task\/[1-9]\d*$/.test(hash)) return detailPage;
  return tasksPage;
}

function showPage(focusHeading = false) {
  const page = getPage(window.location.hash);
  const entering = focusHeading && page.hidden;
  for (const section of [tasksPage, overviewPage, newTaskPage, detailPage]) {
    section.hidden = section !== page;
  }

  const activePage = page === detailPage || (page === newTaskPage && window.location.hash !== "#new-task")
    ? tasksPage
    : page;
  const previousTab = navLinks.findIndex((link) => link.hasAttribute("aria-current"));
  const activeTab = navLinks.findIndex((link) => getPage(link.hash) === activePage);
  for (const [index, link] of navLinks.entries()) {
    if (index === activeTab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  if (page === tasksPage) loadExpandedCardSteps();
  if (page === detailPage) renderTaskDetail();
  if (page === overviewPage) renderTaskOverview(allTasks, !retryButton.hidden);
  if (page === newTaskPage) renderTaskEditor();
  else editorRoute = null;
  const heading = page.querySelector("h1");
  document.title = `${heading.textContent} | Smart To-Do Assistant`;
  if (focusHeading) heading.focus({ preventScroll: true });
  if (entering && page.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    pageTransition?.cancel();
    const direction = Math.sign(activeTab - previousTab);
    const keyframes = direction
      ? [
          { transform: `translateX(calc(${direction} * min(28vw, 112px)))`, opacity: 0.82 },
          { transform: "translateX(0)", opacity: 1 },
        ]
      : [{ opacity: 0.76 }, { opacity: 1 }];
    pageTransition = page.animate(keyframes, {
      duration: direction ? 220 : 150,
      easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
    });
  }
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

window.addEventListener("hashchange", () => {
  detailFeedback.textContent = "";
  window.scrollTo(0, 0);
  showPage(true);
});

async function generateSteps(task) {
  const taskId = task.task_id;
  const state = breakdowns.get(taskId) ?? { steps: [] };
  if (state.busy || (!isTaskPreview && !state.loaded)) return;

  state.busy = "generating";
  state.error = null;
  breakdowns.set(taskId, state);
  renderTaskStepPanels(taskId);
  try {
    state.steps = await getTaskSteps(task);
    state.saved = false;
  } catch {
    state.error = "generate";
  } finally {
    state.busy = null;
    renderTaskStepPanels(taskId);
  }
}

const newTaskTitle = newTaskForm.elements.namedItem("title");
newTaskTitle.addEventListener("input", () => newTaskTitle.setCustomValidity(""));
cancelNewTask.addEventListener("click", () => newTaskForm.reset());

newTaskForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (savingTask || loadingTasks || newTaskForm.hidden) return;
  const originHash = window.location.hash;
  const editId = originHash.endsWith("/edit") ? Number(originHash.split("/")[1]) : null;
  const current = allTasks?.find((task) => task.task_id === editId);
  if (editId !== null && !current) return;
  const fields = new FormData(newTaskForm);
  const title = String(fields.get("title")).trim();
  if (!title) {
    newTaskTitle.setCustomValidity("Enter a task title.");
    newTaskTitle.reportValidity();
    return;
  }
  const importance = fields.get("importance");
  if (!importance) {
    newTaskForm.elements.namedItem("importance").reportValidity();
    return;
  }
  const values = {
    title,
    description: String(fields.get("description")).trim() || null,
    due_date: fields.get("due_date") || null,
    duration: fields.get("duration") ? Number(fields.get("duration")) : null,
    importance: Number(importance),
  };
  const changes = current
    ? Object.fromEntries(Object.entries(values).filter(([name, value]) => (current[name] ?? null) !== value))
    : values;
  if (current && Object.keys(changes).length === 0) {
    window.location.hash = `#task/${editId}`;
    return;
  }

  savingTask = true;
  syncTaskControls();
  editorFeedback.textContent = "Saving…";
  try {
    const saved = current ? await updateTask(editId, changes) : await createTask(values);
    if (current && ("title" in changes || "description" in changes)) breakdowns.delete(editId);
    const synced = await reconcileSavedTask(current, saved);
    if (window.location.hash === originHash) {
      window.location.hash = synced ? `#task/${saved.task_id}` : "#tasks";
    }
  } catch (error) {
    if (window.location.hash === originHash) editorFeedback.textContent = error.message;
  } finally {
    savingTask = false;
    syncTaskControls();
  }
});

function showInitialPage() {
  const visitKey = "smart-to-do-assistant:visited";
  let firstVisit = true;
  try {
    firstVisit = window.localStorage.getItem(visitKey) !== "1";
    if (firstVisit) window.localStorage.setItem(visitKey, "1");
  } catch {
    // Storage may be unavailable when opening the standalone preview.
  }

  if (firstVisit && !window.location.hash) {
    window.history.replaceState(null, "", "#new-task");
  }
  showPage();
}

showInitialPage();

refreshButton.addEventListener("click", () => {
  listFeedback.textContent = "";
  if (!isTaskPreview) {
    for (const [taskId, state] of breakdowns) {
      if (!state.busy && (state.saved || !state.steps.length)) breakdowns.delete(taskId);
    }
  }
  loadTasks();
});
retryButton.addEventListener("click", async () => {
  await loadTasks();
  if (document.activeElement === document.body) {
    (retryButton.hidden ? refreshButton : retryButton).focus();
  }
});
loadTasks();
