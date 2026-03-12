import { v4 as uuidv4 } from 'uuid';
import { FileStore } from './file.js';
import { Task, TaskLog, TaskStatus, VALID_TRANSITIONS } from '../types/index.js';
import { logger } from '../utils/logger.js';

export class TaskStore {
  private store: FileStore;

  constructor(store: FileStore) {
    this.store = store;
  }

  private index(): string[] {
    return this.store.readIndex();
  }

  private saveIndex(ids: string[]): void {
    this.store.writeIndex(ids);
  }

  async findAll(): Promise<Task[]> {
    const ids = this.index();
    const tasks: Task[] = [];
    for (const id of ids) {
      const task = await this.findById(id);
      if (task) tasks.push(task);
    }
    return tasks;
  }

  async findById(id: string): Promise<Task | undefined> {
    return this.store.readTask<Task>(id, 'task.json', undefined);
  }

  async findByStatus(status: TaskStatus): Promise<Task[]> {
    const tasks = await this.findAll();
    return tasks.filter(t => t.status === status);
  }

  async findByAssignee(assigneeId: string): Promise<Task[]> {
    const tasks = await this.findAll();
    return tasks.filter(t => t.assigneeId === assigneeId);
  }

  async findByBoard(boardId: string): Promise<Task[]> {
    const tasks = await this.findAll();
    return tasks.filter(t => t.boardId === boardId);
  }

  async create(data: {
    title: string;
    description: string;
    priority: Task['priority'];
    createdBy: string;
    boardId?: string | null;
    parentTaskId?: string | null;
    delegationChain?: string[];
  }): Promise<Task> {
    const now = Date.now();
    const taskId = uuidv4();

    const task: Task = {
      id: taskId,
      title: data.title,
      description: data.description,
      status: 'created',
      priority: data.priority,
      assigneeId: null,
      createdBy: data.createdBy,
      boardId: data.boardId || null,
      parentTaskId: data.parentTaskId || null,
      delegationChain: data.delegationChain || [],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      logs: [
        {
          id: uuidv4(),
          action: 'task_created',
          actor: data.createdBy,
          timestamp: now,
        },
      ],
    };

    // Save task to its own directory
    this.store.writeTask(taskId, 'task.json', task);

    // Add to index
    await this.store.addToIndex(taskId);

    logger.info('Task created', { taskId, title: task.title });

    return task;
  }

  async update(id: string, data: Partial<Pick<Task, 'title' | 'description' | 'priority' | 'boardId'>>, actor: string): Promise<Task | null> {
    const task = await this.findById(id);
    if (!task) return null;

    const now = Date.now();

    if (data.title !== undefined) task.title = data.title;
    if (data.description !== undefined) task.description = data.description;
    if (data.priority !== undefined) task.priority = data.priority;
    if (data.boardId !== undefined) task.boardId = data.boardId;
    task.updatedAt = now;

    task.logs.push({
      id: uuidv4(),
      action: 'task_updated',
      actor,
      timestamp: now,
      details: data,
    });

    this.store.writeTask(id, 'task.json', task);
    logger.info('Task updated', { taskId: id });

    return task;
  }

  async delete(id: string): Promise<boolean> {
    const task = await this.findById(id);
    if (!task) return false;

    // Delete task directory
    this.store.deleteTaskDir(id);

    // Remove from index
    await this.store.removeFromIndex(id);

    logger.info('Task deleted', { taskId: id });
    return true;
  }

  async assign(id: string, assigneeId: string, actor: string): Promise<Task | null> {
    const task = await this.findById(id);
    if (!task) return null;

    const now = Date.now();

    task.assigneeId = assigneeId;
    task.status = task.status === 'created' ? 'assigned' : task.status;
    task.updatedAt = now;

    task.logs.push({
      id: uuidv4(),
      action: 'task_assigned',
      actor,
      timestamp: now,
      details: { assigneeId },
    });

    this.store.writeTask(id, 'task.json', task);
    logger.info('Task assigned', { taskId: id, assigneeId });

    return task;
  }

  async updateStatus(id: string, newStatus: TaskStatus, actor: string, details?: Record<string, unknown>): Promise<Task | null> {
    const task = await this.findById(id);
    if (!task) return null;

    const now = Date.now();
    const currentStatus = task.status;

    const allowedTransitions = VALID_TRANSITIONS[currentStatus];
    if (!allowedTransitions.includes(newStatus)) {
      logger.warn('Invalid status transition', { taskId: id, from: currentStatus, to: newStatus });
      throw new Error(`Invalid status transition from ${currentStatus} to ${newStatus}`);
    }

    task.status = newStatus;
    task.updatedAt = now;

    if (['completed', 'partial', 'failed'].includes(newStatus)) {
      task.completedAt = now;
    }

    task.logs.push({
      id: uuidv4(),
      action: `status_changed_to_${newStatus}`,
      actor,
      timestamp: now,
      details,
    });

    this.store.writeTask(id, 'task.json', task);
    logger.info('Task status changed', { taskId: id, status: newStatus });

    return task;
  }

  async addLog(id: string, action: string, actor: string, details?: Record<string, unknown>): Promise<Task | null> {
    const task = await this.findById(id);
    if (!task) return null;

    const now = Date.now();

    task.logs.push({
      id: uuidv4(),
      action,
      actor,
      timestamp: now,
      details,
    });
    task.updatedAt = now;

    this.store.writeTask(id, 'task.json', task);
    return task;
  }
}
