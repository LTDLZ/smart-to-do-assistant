import { Router } from 'express';
import { listTasks, getTaskById } from '../services/tasks.service.js';
import { breakdownTask } from '../services/ai.service.js';

const router = Router();

/**
 * GET /api/tasks
 * Returns every task as a JSON array.
 */
router.get('/', (req, res) => {
  const tasks = listTasks();
  res.json(tasks);
});

/**
 * POST /api/tasks/:taskID/breakdown
 * Generates actionable steps for a task.
 */
router.post('/:taskID/breakdown', async (req, res, next) => {
  try {
    const taskId = Number(req.params.taskID);

    if (!Number.isSafeInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ error: 'Invalid task ID' });
    }

    const task = getTaskById(taskId);

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const steps = await breakdownTask(task);

    res.json({
      task_id: taskId,
      steps: steps
    });
  } catch (error) {
    next(error);
  }
});

export default router;
