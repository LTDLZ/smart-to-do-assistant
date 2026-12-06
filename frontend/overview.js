function createTaskOverview(page) {
  const dashboard = page.querySelector(".overview-dashboard");
  const statusMessage = page.querySelector("#overview-status");
  const summaryButtons = [...page.querySelectorAll("[data-deadline-range]")];
  const summaryResult = page.querySelector("#overview-summary-result");
  const calendarMonth = page.querySelector("#overview-calendar-month");
  const calendarGrid = page.querySelector(".overview-calendar-grid");
  const noDueDate = page.querySelector("[data-no-due-date]");
  const calendarResult = page.querySelector("#overview-calendar-result");
  const matrix = page.querySelector(".overview-matrix");
  const matrixResult = page.querySelector("#overview-matrix-result");
  const rankingResult = page.querySelector("#overview-ranking-result");
  const rankingButtons = [...page.querySelectorAll("[data-ranking]")];
  const dateFormat = new Intl.DateTimeFormat("en-CA", {
    dateStyle: "full",
    timeZone: "UTC",
  });
  const monthFormat = new Intl.DateTimeFormat("en-CA", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const summaryTitles = { overdue: "Overdue", today: "Due Today", week: "Next 7 Days" };

  let today = localDate();
  let shownMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  let selectedDate = dateKey(today);
  let selectedRange = null;
  let selectedCell = null;
  let ranking = "urgency";
  let openTasks = [];
  let deadlineGroups = new Map();
  let scoreGroups = new Map();
  let deadlineRanges = {};

  // Use the local calendar date and do day arithmetic in UTC to avoid DST gaps.
  function localDate() {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  function dateKey(date) {
    return date.toISOString().slice(0, 10);
  }

  function groupTask(groups, key, task) {
    const group = groups.get(key) ?? [];
    group.push(task);
    groups.set(key, group);
  }

  function renderTaskLinks(target, tasks, emptyMessage, metric) {
    if (tasks.length === 0) {
      const message = document.createElement("p");
      message.className = "overview-empty";
      message.textContent = emptyMessage;
      target.replaceChildren(message);
      return;
    }

    const list = document.createElement(metric ? "ol" : "ul");
    list.className = "overview-task-links";
    if (metric) {
      list.classList.add("overview-ranked-tasks");
      list.setAttribute("role", "list");
    }
    for (const [index, task] of tasks.entries()) {
      const item = document.createElement("li");
      if (metric) {
        const rank = document.createElement("span");
        rank.className = "overview-rank";
        rank.setAttribute("aria-hidden", "true");
        rank.textContent = index + 1;
        item.append(rank);
      }
      const link = document.createElement("a");
      link.href = `#task/${task.task_id}`;
      link.textContent = task.title;
      item.append(link);
      if (metric) {
        const score = document.createElement("span");
        score.className = "overview-score";
        score.textContent = task[metric] == null ? "Not rated" : `${task[metric]}/5`;
        item.append(score);
      }
      list.append(item);
    }
    target.replaceChildren(list);
  }

  function renderSelection(result, title, tasks, emptyMessage) {
    result.querySelector(".overview-selection-title").textContent = title;
    renderTaskLinks(result.querySelector(".overview-selection-content"), tasks, emptyMessage);
  }

  function renderSummary() {
    for (const button of summaryButtons) {
      const range = button.dataset.deadlineRange;
      button.querySelector("[data-overview-count]").textContent = deadlineRanges[range].length;
      button.setAttribute("aria-pressed", String(range === selectedRange));
    }
    summaryResult.hidden = selectedRange === null;
    if (selectedRange) {
      renderSelection(summaryResult, summaryTitles[selectedRange], deadlineRanges[selectedRange], "No open tasks in this range.");
    }
  }

  function renderCalendarSelection() {
    noDueDate.setAttribute("aria-pressed", String(selectedDate === null));
    for (const day of calendarGrid.querySelectorAll("[data-calendar-day]")) {
      day.setAttribute("aria-pressed", String(day.dataset.calendarDay === selectedDate));
    }

    const selectedTasks = deadlineGroups.get(selectedDate) ?? [];
    if (selectedDate === null) {
      renderSelection(calendarResult, "No Due Date", selectedTasks, "All open tasks have a due date.");
      return;
    }
    const date = new Date(`${selectedDate}T00:00:00Z`);
    renderSelection(calendarResult, dateFormat.format(date), selectedTasks, "No open tasks due that day.");
  }

  function renderCalendar() {
    const year = shownMonth.getUTCFullYear();
    const month = shownMonth.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const todayKey = dateKey(today);
    const cells = [];
    for (let blank = 0; blank < shownMonth.getUTCDay(); blank += 1) {
      cells.push(document.createElement("span"));
    }
    for (let day = 1; day <= lastDay; day += 1) {
      const date = new Date(Date.UTC(year, month, day));
      const key = dateKey(date);
      const count = deadlineGroups.get(key)?.length ?? 0;
      const button = document.createElement("button");
      button.className = "overview-day";
      button.type = "button";
      button.dataset.calendarDay = key;
      button.setAttribute("aria-controls", calendarResult.id);
      button.setAttribute("aria-label", `${dateFormat.format(date)}, ${count} open tasks due`);
      if (key === todayKey) button.setAttribute("aria-current", "date");
      button.textContent = day;
      if (count > 0) {
        const badge = document.createElement("span");
        badge.className = "overview-day-count";
        badge.textContent = count;
        button.append(badge);
      }
      cells.push(button);
    }
    calendarMonth.textContent = monthFormat.format(shownMonth);
    calendarGrid.replaceChildren(...cells);
    noDueDate.querySelector("[data-overview-count]").textContent = `(${deadlineGroups.get(null)?.length ?? 0})`;
    renderCalendarSelection();
  }

  function axisTick(value) {
    const tick = document.createElement("span");
    tick.className = "overview-axis-tick";
    tick.setAttribute("aria-hidden", "true");
    tick.textContent = value;
    return tick;
  }

  function renderMatrixSelection() {
    for (const cell of matrix.querySelectorAll("[data-score-cell]")) {
      cell.setAttribute("aria-pressed", String(cell.dataset.scoreCell === selectedCell));
    }
    matrixResult.hidden = selectedCell === null;
    if (!selectedCell) return;
    const [urgency, importance] = selectedCell.split(",");
    renderSelection(matrixResult, `Urgency ${urgency} · Importance ${importance}`,
      scoreGroups.get(selectedCell) ?? [], "No open tasks in this group.");
  }

  function renderMatrix() {
    const cells = [];
    for (let importance = 5; importance >= 1; importance -= 1) {
      cells.push(axisTick(importance));
      for (let urgency = 1; urgency <= 5; urgency += 1) {
        const key = `${urgency},${importance}`;
        const count = scoreGroups.get(key)?.length ?? 0;
        const button = document.createElement("button");
        button.className = "overview-score-cell";
        button.type = "button";
        button.dataset.scoreCell = key;
        button.dataset.importance = importance;
        button.dataset.urgency = urgency;
        button.setAttribute("aria-label", `Urgency ${urgency}, importance ${importance}, ${count} open tasks`);
        button.setAttribute("aria-controls", matrixResult.id);
        button.disabled = count === 0;
        if (count > 0) button.textContent = count;
        cells.push(button);
      }
    }
    cells.push(axisTick(""));
    for (let urgency = 1; urgency <= 5; urgency += 1) cells.push(axisTick(urgency));
    matrix.replaceChildren(...cells);
    renderMatrixSelection();
  }

  function renderRanking() {
    for (const button of rankingButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.ranking === ranking));
    }
    const topTasks = [...openTasks]
      .sort((a, b) => (b[ranking] ?? 0) - (a[ranking] ?? 0))
      .slice(0, 3);
    renderTaskLinks(rankingResult, topTasks, "No open tasks to rank.", ranking);
  }

  page.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { deadlineRange, monthOffset, calendarDay, scoreCell } = button.dataset;
    if (deadlineRange) {
      selectedRange = selectedRange === deadlineRange ? null : deadlineRange;
      renderSummary();
    } else if (monthOffset) {
      shownMonth = new Date(Date.UTC(shownMonth.getUTCFullYear(), shownMonth.getUTCMonth() + Number(monthOffset), 1));
      selectedDate = dateKey(shownMonth);
      renderCalendar();
    } else if (calendarDay || button === noDueDate) {
      selectedDate = calendarDay ?? null;
      renderCalendarSelection();
    } else if (scoreCell) {
      selectedCell = selectedCell === scoreCell ? null : scoreCell;
      renderMatrixSelection();
    } else if (button.dataset.ranking) {
      ranking = button.dataset.ranking;
      renderRanking();
    }
  });

  return function renderOverview(tasks, loadFailed = false) {
    dashboard.hidden = tasks === null;
    statusMessage.hidden = tasks !== null;
    if (tasks === null) {
      statusMessage.textContent = loadFailed ? "Couldn’t load tasks. Retry from Task List." : "Loading tasks…";
      return;
    }

    today = localDate();
    const todayKey = dateKey(today);
    const weekEnd = new Date(today);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    const weekKey = dateKey(weekEnd);
    openTasks = tasks.filter((task) => task.status !== "Completed");
    deadlineGroups = new Map();
    scoreGroups = new Map();
    deadlineRanges = { overdue: [], today: [], week: [] };

    for (const task of openTasks) {
      const due = task.due_date || null;
      groupTask(deadlineGroups, due, task);
      groupTask(scoreGroups, `${task.urgency},${task.importance}`, task);
      if (!due) continue;
      if (due < todayKey) deadlineRanges.overdue.push(task);
      else if (due === todayKey) deadlineRanges.today.push(task);
      else if (due <= weekKey) deadlineRanges.week.push(task);
    }

    renderSummary();
    renderCalendar();
    renderMatrix();
    renderRanking();
  };
}
