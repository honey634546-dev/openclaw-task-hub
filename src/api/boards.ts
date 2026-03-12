import { Router, Request, Response } from 'express';
import { BoardStore } from '../store/boards.js';
import { Board, ApiResponse, WSMessage } from '../types/index.js';

type BoardRouterDeps = {
  boardStore: BoardStore;
  broadcast: (msg: WSMessage) => void;
};

export function createBoardRouter(deps: BoardRouterDeps): Router {
  const { boardStore, broadcast } = deps;
  const router = Router();

  // GET /api/boards - List all boards
  router.get('/', async (req: Request, res: Response) => {
    try {
      const boards = await boardStore.findAll();

      const response: ApiResponse<Board[]> = {
        success: true,
        data: boards,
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

  // GET /api/boards/:id - Get board by ID
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const board = await boardStore.findById(req.params.id);

      if (!board) {
        const response: ApiResponse = {
          success: false,
          error: 'Board not found',
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Board> = {
        success: true,
        data: board,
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

  // POST /api/boards - Create a new board
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { name, description } = req.body;

      if (!name) {
        const response: ApiResponse = {
          success: false,
          error: 'name is required',
        };
        return res.status(400).json(response);
      }

      const board = await boardStore.create({ name, description });

      broadcast({
        type: 'board:created',
        payload: board,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Board> = {
        success: true,
        data: board,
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

  // PATCH /api/boards/:id - Update a board
  router.patch('/:id', async (req: Request, res: Response) => {
    try {
      const { name, description } = req.body;

      const board = await boardStore.update(req.params.id, { name, description });

      if (!board) {
        const response: ApiResponse = {
          success: false,
          error: 'Board not found',
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Board> = {
        success: true,
        data: board,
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

  // DELETE /api/boards/:id - Delete a board
  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const deleted = await boardStore.delete(req.params.id);

      if (!deleted) {
        const response: ApiResponse = {
          success: false,
          error: 'Board not found',
        };
        return res.status(404).json(response);
      }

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

  // POST /api/boards/:id/tasks/:taskId - Add task to board
  router.post('/:id/tasks/:taskId', async (req: Request, res: Response) => {
    try {
      const board = await boardStore.addTask(req.params.id, req.params.taskId);

      if (!board) {
        const response: ApiResponse = {
          success: false,
          error: 'Board not found',
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Board> = {
        success: true,
        data: board,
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

  // DELETE /api/boards/:id/tasks/:taskId - Remove task from board
  router.delete('/:id/tasks/:taskId', async (req: Request, res: Response) => {
    try {
      const board = await boardStore.removeTask(req.params.id, req.params.taskId);

      if (!board) {
        const response: ApiResponse = {
          success: false,
          error: 'Board not found',
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Board> = {
        success: true,
        data: board,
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
