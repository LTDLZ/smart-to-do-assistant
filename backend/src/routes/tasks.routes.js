import { Router } from 'express';
import {
  createTask,
  deleteTask,
  deleteTaskSteps,
  getTaskById,
  getTaskSteps,
  listTasks,
  replaceTask,
  saveTaskSteps,
  updateTaskFields,
} from '../services/tasks.service.js';
import { breakdownTask } from '../services/ai.service.js';
import { httpError } from '../utils/errors.js';

const router = Router();

function parseTaskId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw httpError(400, 'Invalid task ID');
  return id;
}

/** Handler for a task list filtered by status. `'all'` returns everything. */
function listHandler(status) {
  return async (req, res, next) => {
    try {
      res.json(await listTasks({ status }));
    } catch (error) {
      next(error);
    }
  };
}

// Status lists. Declared before /:taskID so they are not read as task ids.
router.get('/', listHandler('all'));
router.get('/pending', listHandler('Pending'));
router.get('/in-progress', listHandler('In Progress'));
router.get('/completed', listHandler('Completed'));

/** POST /api/tasks - create a task. */
router.post('/', async (req, res, next) => {
  try {
    res.status(201).json(await createTask(req.body ?? {}));
  } catch (error) {
    next(error);
  }
});

/** POST /api/tasks/:taskID/breakdown - AI steps for one task. */
router.post('/:taskID/breakdown', async (req, res, next) => {
  try {
    const taskId = parseTaskId(req.params.taskID);

    const task = await getTaskById(taskId);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    res.json({ task_id: taskId, steps: await breakdownTask(task) });
  } catch (error) {
    next(error);
  }
});

/** GET /api/tasks/:taskID/steps - saved steps, an empty array when none. */
router.get('/:taskID/steps', async (req, res, next) => {
  try {
    const result = await getTaskSteps(parseTaskId(req.params.taskID));
    if (!result) return res.status(404).json({ error: 'Task not found' });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

/** POST and PUT /api/tasks/:taskID/steps - replace the saved steps. */
const replaceSteps = async (req, res, next) => {
  try {
    const result = await saveTaskSteps(parseTaskId(req.params.taskID), req.body ?? {});
    if (!result) return res.status(404).json({ error: 'Task not found' });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

router.post('/:taskID/steps', replaceSteps);
router.put('/:taskID/steps', replaceSteps);

/** DELETE /api/tasks/:taskID/steps - clear the saved steps. */
router.delete('/:taskID/steps', async (req, res, next) => {
  try {
    const removed = await deleteTaskSteps(parseTaskId(req.params.taskID));
    if (!removed) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

/** GET /api/tasks/:taskID - one task. */
router.get('/:taskID', async (req, res, next) => {
  try {
    const task = await getTaskById(parseTaskId(req.params.taskID));
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (error) {
    next(error);
  }
});

/** PUT /api/tasks/:taskID - replace a task. */
router.put('/:taskID', async (req, res, next) => {
  try {
    const task = await replaceTask(parseTaskId(req.params.taskID), req.body ?? {});
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (error) {
    next(error);
  }
});

/** PATCH /api/tasks/:taskID - update only the supplied fields. */
router.patch('/:taskID', async (req, res, next) => {
  try {
    const task = await updateTaskFields(parseTaskId(req.params.taskID), req.body ?? {});
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(task);
  } catch (error) {
    next(error);
  }
});

/** DELETE /api/tasks/:taskID - remove a task. */
router.delete('/:taskID', async (req, res, next) => {
  try {
    const removed = await deleteTask(parseTaskId(req.params.taskID));
    if (!removed) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
