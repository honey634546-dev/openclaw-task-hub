import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'fs';
import { join } from 'path';
import { logger } from '../utils/logger.js';

export interface FileStoreOptions {
  dataDir: string;
}

export class FileStore {
  private dataDir: string;
  private tasksDir: string;
  private locks: Map<string, boolean> = new Map();

  constructor(options: FileStoreOptions) {
    this.dataDir = options.dataDir;
    this.tasksDir = join(this.dataDir, 'tasks');
    this.ensureDataDir();
  }

  private ensureDataDir(): void {
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true });
      logger.info('Created data directory', { path: this.dataDir });
    }
    if (!existsSync(this.tasksDir)) {
      mkdirSync(this.tasksDir, { recursive: true });
      logger.info('Created tasks directory', { path: this.tasksDir });
    }
  }

  private getFilePath(filename: string): string {
    return join(this.dataDir, filename);
  }

  getTaskDir(taskId: string): string {
    return join(this.tasksDir, taskId);
  }

  ensureTaskDir(taskId: string): string {
    const dir = this.getTaskDir(taskId);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  async acquireLock(filename: string): Promise<() => void> {
    const filePath = this.getFilePath(filename);

    const maxWait = 5000;
    const startWait = Date.now();

    while (this.locks.get(filePath)) {
      if (Date.now() - startWait > maxWait) {
        throw new Error(`Lock acquisition timeout for ${filename}`);
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    this.locks.set(filePath, true);
    logger.debug('Acquired lock', { file: filename });

    return () => {
      this.locks.set(filePath, false);
      logger.debug('Released lock', { file: filename });
    };
  }

  read<T>(filename: string, defaultValue: T): T {
    const filePath = this.getFilePath(filename);

    if (!existsSync(filePath)) {
      logger.debug('File not found, returning default', { file: filename });
      return defaultValue;
    }

    try {
      const content = readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T;
    } catch (error) {
      logger.error('Failed to read file', { file: filename, error });
      return defaultValue;
    }
  }

  write<T>(filename: string, data: T): void {
    const filePath = this.getFilePath(filename);

    try {
      writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      logger.debug('Wrote file', { file: filename });
    } catch (error) {
      logger.error('Failed to write file', { file: filename, error });
      throw error;
    }
  }

  // Task-specific file operations
  readTask<T>(taskId: string, filename: string, defaultValue: T): T {
    const filePath = join(this.getTaskDir(taskId), filename);
    if (!existsSync(filePath)) {
      return defaultValue;
    }
    try {
      const content = readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T;
    } catch (error) {
      logger.error('Failed to read task file', { taskId, file: filename, error });
      return defaultValue;
    }
  }

  writeTask<T>(taskId: string, filename: string, data: T): void {
    const dir = this.ensureTaskDir(taskId);
    const filePath = join(dir, filename);
    try {
      writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      logger.debug('Wrote task file', { taskId, file: filename });
    } catch (error) {
      logger.error('Failed to write task file', { taskId, file: filename, error });
      throw error;
    }
  }

  deleteTaskDir(taskId: string): void {
    const dir = this.getTaskDir(taskId);
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true });
      logger.debug('Deleted task directory', { taskId });
    }
  }

  listTaskIds(): string[] {
    if (!existsSync(this.tasksDir)) {
      return [];
    }
    return readdirSync(this.tasksDir).filter(f => {
      // Only return directories (tasks)
      return existsSync(join(this.tasksDir, f));
    });
  }

  // Index operations
  private getIndexPath(): string {
    return join(this.dataDir, 'task-index.json');
  }

  readIndex(): string[] {
    const indexPath = this.getIndexPath();
    if (!existsSync(indexPath)) {
      return [];
    }
    try {
      const content = readFileSync(indexPath, 'utf-8');
      return JSON.parse(content) as string[];
    } catch {
      return [];
    }
  }

  writeIndex(ids: string[]): void {
    const indexPath = this.getIndexPath();
    try {
      writeFileSync(indexPath, JSON.stringify(ids, null, 2), 'utf-8');
      logger.debug('Wrote index', { count: ids.length });
    } catch (error) {
      logger.error('Failed to write index', { error });
      throw error;
    }
  }

  async addToIndex(taskId: string): Promise<void> {
    const index = this.readIndex();
    if (!index.includes(taskId)) {
      index.push(taskId);
      this.writeIndex(index);
    }
  }

  async removeFromIndex(taskId: string): Promise<void> {
    const index = this.readIndex();
    const newIndex = index.filter(id => id !== taskId);
    this.writeIndex(newIndex);
  }
}
