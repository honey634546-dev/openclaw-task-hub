import { Router, Request, Response } from 'express';
import { TaskStore } from '../store/tasks.js';
import { AgentStore } from '../store/agents.js';
import { Task, TaskStatus, ApiResponse, WSMessage } from '../types/index.js';

type TaskRouterDeps = {
  taskStore: TaskStore;
  agentStore: AgentStore;
  broadcast: (msg: WSMessage) => void;
};

export function createTaskRouter(deps: TaskRouterDeps): Router {
  const { taskStore, agentStore, broadcast } = deps;
  const router = Router();

  // GET /api/tasks - List all tasks
  router.get('/', async (req: Request, res: Response) => {
    try {
      const { status, assigneeId, boardId } = req.query;

      let tasks: Task[];

      if (status) {
        tasks = await taskStore.findByStatus(status as TaskStatus);
      } else if (assigneeId) {
        tasks = await taskStore.findByAssignee(assigneeId as string);
      } else if (boardId) {
        tasks = await taskStore.findByBoard(boardId as string);
      } else {
        tasks = await taskStore.findAll();
      }

      const response: ApiResponse<Task[]> = {
        success: true,
        data: tasks,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // GET /api/tasks/:id - Get task by ID
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const task = await taskStore.findById(req.params.id);

      if (!task) {
        const response: ApiResponse = {
          success: false,
          error: 'Task not found',
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Task> = {
        success: true,
        data: task,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // POST /api/tasks - Create a new task
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { title, description, priority, createdBy, boardId, parentTaskId, delegationChain } = req.body;

      if (!title || !createdBy) {
        const response: ApiResponse = {
          success: false,
          error: 'Title and createdBy are required',
        };
        return res.status(400).json(response);
      }

      const task = await taskStore.create({
        title,
        description: description || '',
        priority: priority || 'medium',
        createdBy,
        boardId,
        parentTaskId,
        delegationChain,
      });

      broadcast({
        type: 'task:created',
        payload: task,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Task> = {
        success: true,
        data: task,
      };

      res.status(201).json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // PATCH /api/tasks/:id - Update a task
  router.patch('/:id', async (req: Request, res: Response) => {
    try {
      const { title, description, priority, boardId } = req.body;
      const actor = req.headers['x-actor'] as string || 'system';

      const task = await taskStore.update(
        req.params.id,
        { title, description, priority, boardId },
        actor
      );

      if (!task) {
        const response: ApiResponse = {
          success: false,
          error: 'Task not found',
        };
        return res.status(404).json(response);
      }

      broadcast({
        type: 'task:updated',
        payload: task,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Task> = {
        success: true,
        data: task,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // DELETE /api/tasks/:id - Delete a task
  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const deleted = await taskStore.delete(req.params.id);

      if (!deleted) {
        const response: ApiResponse = {
          success: false,
          error: 'Task not found',
        };
        return res.status(404).json(response);
      }

      broadcast({
        type: 'task:deleted',
        payload: { id: req.params.id },
        timestamp: Date.now(),
      });

      const response: ApiResponse = {
        success: true,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // POST /api/tasks/:id/assign - Assign task to agent
  router.post('/:id/assign', async (req: Request, res: Response) => {
    try {
      const { assigneeId } = req.body;
      const actor = req.headers['x-actor'] as string || 'system';

      if (!assigneeId) {
        const response: ApiResponse = {
          success: false,
          error: 'assigneeId is required',
        };
        return res.status(400).json(response);
      }

      // Verify agent exists
      const agent = await agentStore.findById(assigneeId);
      if (!agent) {
        const response: ApiResponse = {
          success: false,
          error: 'Agent not found',
        };
        return res.status(404).json(response);
      }

      const task = await taskStore.assign(req.params.id, assigneeId, actor);

      if (!task) {
        const response: ApiResponse = {
          success: false,
          error: 'Task not found',
        };
        return res.status(404).json(response);
      }

      // Update agent's current task
      await agentStore.setCurrentTask(assigneeId, task.id);

      broadcast({
        type: 'task:assigned',
        payload: task,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Task> = {
        success: true,
        data: task,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // POST /api/tasks/:id/status - Update task status
  router.post('/:id/status', async (req: Request, res: Response) => {
    try {
      const { status, details } = req.body;
      const actor = req.headers['x-actor'] as string || 'system';

      if (!status) {
        const response: ApiResponse = {
          success: false,
          error: 'status is required',
        };
        return res.status(400).json(response);
      }

      const task = await taskStore.updateStatus(req.params.id, status as TaskStatus, actor, details);

      if (!task) {
        const response: ApiResponse = {
          success: false,
          error: 'Task not found or invalid status transition',
        };
        return res.status(404).json(response);
      }

      // Clear agent's current task if completed
      if (task.assigneeId && ['completed', 'partial', 'failed'].includes(status)) {
        await agentStore.setCurrentTask(task.assigneeId, null);
      }

      broadcast({
        type: 'task:status_changed',
        payload: task,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Task> = {
        success: true,
        data: task,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(400).json(response);
    }
  });

  // POST /api/tasks/tool - Unified tool endpoint for agents
  router.post('/tool', async (req: Request, res: Response) => {
    try {
      const { action, task_id, title, description, priority, assigneeId, status, delegationChain, details } = req.body;
      const actor = req.headers['x-actor'] as string || 'agent';
      const taskId = task_id;

      let result: Task | null = null;

      switch (action) {
        case 'create': {
          if (!title) {
            return res.status(400).json({ success: false, error: 'title is required' });
          }
          result = await taskStore.create({
            title,
            description: description || '',
            priority: priority || 'medium',
            createdBy: actor,
            delegationChain,
          });

          // Auto-assign if specified
          if (assigneeId && result) {
            result = await taskStore.assign(result.id, assigneeId, actor);
            await agentStore.setCurrentTask(assigneeId, result.id);
          }
          break;
        }

        case 'update_status': {
          if (!taskId || !status) {
            return res.status(400).json({ success: false, error: 'task_id and status are required' });
          }
          result = await taskStore.updateStatus(taskId, status as TaskStatus, actor, details);

          // Clear agent's current task if completed
          if (result?.assigneeId && ['completed', 'partial', 'failed'].includes(status)) {
            await agentStore.setCurrentTask(result.assigneeId, null);
          }
          break;
        }

        case 'assign': {
          if (!taskId || !assigneeId) {
            return res.status(400).json({ success: false, error: 'task_id and assigneeId are required' });
          }
          result = await taskStore.assign(taskId, assigneeId, actor);
          await agentStore.setCurrentTask(assigneeId, taskId);
          break;
        }

        case 'get': {
          if (!taskId) {
            return res.status(400).json({ success: false, error: 'task_id is required' });
          }
          result = await taskStore.findById(taskId) || null;
          break;
        }

        case 'list': {
          const tasks = await taskStore.findAll();
          return res.json({ success: true, data: tasks });
        }

        case 'list_by_agent': {
          if (!assigneeId) {
            return res.status(400).json({ success: false, error: 'assigneeId is required' });
          }
          const tasks = await taskStore.findByAssignee(assigneeId);
          return res.json({ success: true, data: tasks });
        }

        default:
          return res.status(400).json({ success: false, error: `Unknown action: ${action}` });
      }

      if (result) {
        broadcast({
          type: action === 'create' ? 'task:created' : 'task:updated',
          payload: result,
          timestamp: Date.now(),
        });
      }

      const response: ApiResponse<Task | null> = {
        success: true,
        data: result,
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  return router;
}
