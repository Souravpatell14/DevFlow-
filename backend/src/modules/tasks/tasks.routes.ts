import { Router } from 'express';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import {
  addTaskComment,
  addTaskSubtasks,
  deleteSubtask,
  deleteTask,
  getTaskDetail,
  updateSubtask,
  updateTask,
} from './tasks.controller.js';

const tasksRouter = Router();
const subtasksRouter = Router();

tasksRouter.use(requireAuth);
tasksRouter.get('/:taskId', getTaskDetail);
tasksRouter.patch('/:taskId', requireCsrfOrigin, updateTask);
tasksRouter.delete('/:taskId', requireCsrfOrigin, deleteTask);
tasksRouter.post('/:taskId/subtasks', requireCsrfOrigin, addTaskSubtasks);
tasksRouter.post('/:taskId/comments', requireCsrfOrigin, addTaskComment);

subtasksRouter.use(requireAuth);
subtasksRouter.patch('/:subtaskId', requireCsrfOrigin, updateSubtask);
subtasksRouter.delete('/:subtaskId', requireCsrfOrigin, deleteSubtask);

export { tasksRouter, subtasksRouter };
