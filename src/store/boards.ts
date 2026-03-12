import { v4 as uuidv4 } from 'uuid';
import { FileStore } from './file.js';
import { Board } from '../types/index.js';
import { logger } from '../utils/logger.js';

const BOARDS_FILE = 'boards.json';

export class BoardStore {
  private store: FileStore;

  constructor(store: FileStore) {
    this.store = store;
  }

  private readBoards(): Board[] {
    return this.store.read<Board[]>(BOARDS_FILE, []);
  }

  private writeBoards(boards: Board[]): void {
    this.store.write(BOARDS_FILE, boards);
  }

  async findAll(): Promise<Board[]> {
    return this.readBoards();
  }

  async findById(id: string): Promise<Board | undefined> {
    const boards = this.readBoards();
    return boards.find(b => b.id === id);
  }

  async create(data: { name: string; description?: string }): Promise<Board> {
    const boards = this.readBoards();

    const board: Board = {
      id: uuidv4(),
      name: data.name,
      description: data.description || '',
      taskIds: [],
      createdAt: Date.now(),
    };

    boards.push(board);
    this.writeBoards(boards);
    logger.info('Board created', { boardId: board.id, name: board.name });

    return board;
  }

  async update(id: string, data: Partial<Pick<Board, 'name' | 'description'>>): Promise<Board | null> {
    const boards = this.readBoards();
    const index = boards.findIndex(b => b.id === id);

    if (index === -1) {
      return null;
    }

    if (data.name !== undefined) boards[index].name = data.name;
    if (data.description !== undefined) boards[index].description = data.description;

    this.writeBoards(boards);
    logger.info('Board updated', { boardId: id });

    return boards[index];
  }

  async delete(id: string): Promise<boolean> {
    const boards = this.readBoards();
    const index = boards.findIndex(b => b.id === id);

    if (index === -1) {
      return false;
    }

    boards.splice(index, 1);
    this.writeBoards(boards);
    logger.info('Board deleted', { boardId: id });

    return true;
  }

  async addTask(boardId: string, taskId: string): Promise<Board | null> {
    const boards = this.readBoards();
    const index = boards.findIndex(b => b.id === boardId);

    if (index === -1) {
      return null;
    }

    if (!boards[index].taskIds.includes(taskId)) {
      boards[index].taskIds.push(taskId);
      this.writeBoards(boards);
    }

    return boards[index];
  }

  async removeTask(boardId: string, taskId: string): Promise<Board | null> {
    const boards = this.readBoards();
    const index = boards.findIndex(b => b.id === boardId);

    if (index === -1) {
      return null;
    }

    boards[index].taskIds = boards[index].taskIds.filter(id => id !== taskId);
    this.writeBoards(boards);

    return boards[index];
  }
}
