import { Router } from 'express';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import { createBug, listProjectBugs } from '../bugs/bugs.controller.js';
import {
  connectProjectGithub,
  disconnectProjectGithub,
  getProjectDevopsOverview,
} from '../devops/devops.controller.js';
import { createProjectInvite, listProjectInvites } from '../invites/invites.controller.js';
import {
  createMilestone,
  listProjectMilestones,
} from '../milestones/milestones.controller.js';
import { createTask, listProjectTasks } from '../tasks/tasks.controller.js';
import {
  createProject,
  deleteProject,
  getProjectOverview,
  listProjectMembers,
  listProjects,
  removeProjectMember,
  updateProject,
  updateProjectMemberRole,
} from './projects.controller.js';

const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get('/', listProjects);
projectsRouter.post('/', requireCsrfOrigin, createProject);

projectsRouter.get('/:projectId', getProjectOverview);
projectsRouter.patch('/:projectId', requireCsrfOrigin, updateProject);
projectsRouter.delete('/:projectId', requireCsrfOrigin, deleteProject);

projectsRouter.get('/:projectId/members', listProjectMembers);
projectsRouter.patch('/:projectId/members/:userId', requireCsrfOrigin, updateProjectMemberRole);
projectsRouter.delete('/:projectId/members/:userId', requireCsrfOrigin, removeProjectMember);

projectsRouter.get('/:projectId/invites', listProjectInvites);
projectsRouter.post('/:projectId/invites', requireCsrfOrigin, createProjectInvite);

projectsRouter.get('/:projectId/milestones', listProjectMilestones);
projectsRouter.post('/:projectId/milestones', requireCsrfOrigin, createMilestone);

projectsRouter.get('/:projectId/tasks', listProjectTasks);
projectsRouter.post('/:projectId/tasks', requireCsrfOrigin, createTask);

projectsRouter.get('/:projectId/bugs', listProjectBugs);
projectsRouter.post('/:projectId/bugs', requireCsrfOrigin, createBug);

projectsRouter.get('/:projectId/devops', getProjectDevopsOverview);
projectsRouter.post('/:projectId/devops/connect', requireCsrfOrigin, connectProjectGithub);
projectsRouter.delete('/:projectId/devops/disconnect', requireCsrfOrigin, disconnectProjectGithub);

export { projectsRouter };
