import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { logger } from '../utils/logger.js';

export interface FileStoreOptions {
  dataDir: string;
}

export class FileStore {
  private dataDir: string;
  private locks: Map<string, boolean> = new Map();

  constructor(options: FileStoreOptions) {
    this.dataDir = options.dataDir;
    this.ensureDataDir();
  }

  private ensureDataDir(): void {
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true });
      logger.info('Created data directory', { path: this.dataDir });
    }
  }

  private getFilePath(filename: string): string {
    return join(this.dataDir, filename);
  }

  async acquireLock(filename: string): Promise<() => void> {
    const filePath = this.getFilePath(filename);

    // Simple lock implementation using busy-wait with timeout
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

  async readWithLock<T>(filename: string, defaultValue: T): Promise<T> {
    const release = await this.acquireLock(filename);
    try {
      return this.read(filename, defaultValue);
    } finally {
      release();
    }
  }

  async writeWithLock<T>(filename: string, data: T): Promise<void> {
    const release = await this.acquireLock(filename);
    try {
      this.write(filename, data);
    } finally {
      release();
    }
  }
}
