import { v4 as uuidv4 } from 'uuid';
import { FileStore } from './file.js';
import { Task, TaskLog, TaskStatus, VALID_TRANSITIONS } from '../types/index.js';
import { logger } from '../utils/logger.js';

const TASKS_FILE = 'tasks.json';

export class TaskStore {
  private store: FileStore;

  constructor(store: FileStore) {
    this.store = store;
  }

  private readTasks(): Task[] {
    return this.store.read<Task[]>(TASKS_FILE, []);
  }

  private writeTasks(tasks: Task[]): void {
    this.store.write(TASKS_FILE, tasks);
  }

  async findAll(): Promise<Task[]> {
    return this.readTasks();
  }

  async findById(id: string): Promise<Task | undefined> {
    const tasks = this.readTasks();
    return tasks.find(t => t.id === id);
  }

  async findByStatus(status: TaskStatus): Promise<Task[]> {
    const tasks = this.readTasks();
    return tasks.filter(t => t.status === status);
  }

  async findByAssignee(assigneeId: string): Promise<Task[]> {
    const tasks = this.readTasks();
    return tasks.filter(t => t.assigneeId === assigneeId);
  }

  async findByBoard(boardId: string): Promise<Task[]> {
    const tasks = this.readTasks();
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
    const tasks = this.readTasks();
    const now = Date.now();

    const task: Task = {
      id: uuidv4(),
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

    tasks.push(task);
    this.writeTasks(tasks);
    logger.info('Task created', { taskId: task.id, title: task.title });

    return task;
  }

  async update(id: string, data: Partial<Pick<Task, 'title' | 'description' | 'priority' | 'boardId'>>, actor: string): Promise<Task | null> {
    const tasks = this.readTasks();
    const index = tasks.findIndex(t => t.id === id);

    if (index === -1) {
      return null;
    }

    const now = Date.now();
    const task = tasks[index];

    // Update fields
    if (data.title !== undefined) task.title = data.title;
    if (data.description !== undefined) task.description = data.description;
    if (data.priority !== undefined) task.priority = data.priority;
    if (data.boardId !== undefined) task.boardId = data.boardId;
    task.updatedAt = now;

    // Add log
    task.logs.push({
      id: uuidv4(),
      action: 'task_updated',
      actor,
      timestamp: now,
      details: data,
    });

    this.writeTasks(tasks);
    logger.info('Task updated', { taskId: id });

    return task;
  }

  async delete(id: string): Promise<boolean> {
    const tasks = this.readTasks();
    const index = tasks.findIndex(t => t.id === id);

    if (index === -1) {
      return false;
    }

    tasks.splice(index, 1);
    this.writeTasks(tasks);
    logger.info('Task deleted', { taskId: id });

    return true;
  }

  async assign(id: string, assigneeId: string, actor: string): Promise<Task | null> {
    const tasks = this.readTasks();
    const index = tasks.findIndex(t => t.id === id);

    if (index === -1) {
      return null;
    }

    const now = Date.now();
    const task = tasks[index];

    // Update assignment
    task.assigneeId = assigneeId;
    task.status = task.status === 'created' ? 'assigned' : task.status;
    task.updatedAt = now;

    // Add log
    task.logs.push({
      id: uuidv4(),
      action: 'task_assigned',
      actor,
      timestamp: now,
      details: { assigneeId },
    });

    this.writeTasks(tasks);
    logger.info('Task assigned', { taskId: id, assigneeId });

    return task;
  }

  async updateStatus(id: string, newStatus: TaskStatus, actor: string, details?: Record<string, unknown>): Promise<Task | null> {
    const tasks = this.readTasks();
    const index = tasks.findIndex(t => t.id === id);

    if (index === -1) {
      return null;
    }

    const now = Date.now();
    const task = tasks[index];
    const currentStatus = task.status;

    // Validate transition
    const allowedTransitions = VALID_TRANSITIONS[currentStatus];
    if (!allowedTransitions.includes(newStatus)) {
      logger.warn('Invalid status transition', { taskId: id, from: currentStatus, to: newStatus });
      throw new Error(`Invalid status transition from ${currentStatus} to ${newStatus}`);
    }

    task.status = newStatus;
    task.updatedAt = now;

    // Set completedAt for terminal states
    if (['completed', 'partial', 'failed'].includes(newStatus)) {
      task.completedAt = now;
    }

    // Add log
    task.logs.push({
      id: uuidv4(),
      action: `status_changed_to_${newStatus}`,
      actor,
      timestamp: now,
      details,
    });

    this.writeTasks(tasks);
    logger.info('Task status changed', { taskId: id, status: newStatus });

    return task;
  }

  async addLog(id: string, action: string, actor: string, details?: Record<string, unknown>): Promise<Task | null> {
    const tasks = this.readTasks();
    const index = tasks.findIndex(t => t.id === id);

    if (index === -1) {
      return null;
    }

    const now = Date.now();
    const task = tasks[index];

    task.logs.push({
      id: uuidv4(),
      action,
      actor,
      timestamp: now,
      details,
    });
    task.updatedAt = now;

    this.writeTasks(tasks);
    return task;
  }
}
