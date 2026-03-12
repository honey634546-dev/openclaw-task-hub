import { Router, Request, Response } from 'express';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { AgentStore } from '../store/agents.js';
import { Agent, ApiResponse, WSMessage } from '../types/index.js';

const execFileAsync = promisify(execFile);

type AgentRouterDeps = {
  agentStore: AgentStore;
  broadcast: (msg: WSMessage) => void;
};

export function createAgentRouter(deps: AgentRouterDeps): Router {
  const { agentStore, broadcast } = deps;
  const router = Router();

  // GET /api/agents - List all agents
  router.get('/', async (req: Request, res: Response) => {
    try {
      const agents = await agentStore.findAll();

      const response: ApiResponse<Agent[]> = {
        success: true,
        data: agents,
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

  // GET /api/agents/online - List online agents
  router.get('/online', async (req: Request, res: Response) => {
    try {
      const agents = await agentStore.findOnline();

      const response: ApiResponse<Agent[]> = {
        success: true,
        data: agents,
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

  // GET /api/agents/:id - Get agent by ID
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const agent = await agentStore.findById(req.params.id);

      if (!agent) {
        const response: ApiResponse = {
          success: false,
          error: 'Agent not found',
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Agent> = {
        success: true,
        data: agent,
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

  // POST /api/agents/register - Register a new agent
  router.post('/register', async (req: Request, res: Response) => {
    try {
      const { id, name, role, capabilities } = req.body;

      if (!id || !name) {
        const response: ApiResponse = {
          success: false,
          error: 'id and name are required',
        };
        return res.status(400).json(response);
      }

      const agent = await agentStore.register({
        id,
        name,
        role: role || '',
        capabilities,
      });

      broadcast({
        type: 'agent:registered',
        payload: agent,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Agent> = {
        success: true,
        data: agent,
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

  // POST /api/agents/discover - Discover agents from OpenClaw workspace
  router.post('/discover', async (req: Request, res: Response) => {
    try {
      const { workspacePath } = req.body;

      if (!workspacePath) {
        const response: ApiResponse = {
          success: false,
          error: 'workspacePath is required',
        };
        return res.status(400).json(response);
      }

      // Read agents from workspace
      const agentsDir = `${workspacePath}/agents`;

      // Try to discover from workspace
      let discoveredAgents: Array<{ id: string; name: string; role: string }> = [];

      try {
        const { stdout } = await execFileAsync('ls', [agentsDir]);
        const dirs = stdout.trim().split('\n').filter(Boolean);

        for (const dir of dirs) {
          const agentId = dir.trim();
          if (agentId && !agentId.startsWith('.')) {
            discoveredAgents.push({
              id: agentId,
              name: agentId,
              role: '',
            });
          }
        }
      } catch {
        // Agents directory might not exist
        discoveredAgents = [];
      }

      // Register discovered agents
      const registeredAgents: Agent[] = [];
      for (const agent of discoveredAgents) {
        const registered = await agentStore.register(agent);
        registeredAgents.push(registered);
      }

      const response: ApiResponse<Agent[]> = {
        success: true,
        data: registeredAgents,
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

  // PATCH /api/agents/:id/status - Update agent status
  router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
      const { status } = req.body;

      if (!status || !['online', 'offline', 'busy'].includes(status)) {
        const response: ApiResponse = {
          success: false,
          error: 'Valid status is required (online, offline, busy)',
        };
        return res.status(400).json(response);
      }

      const agent = await agentStore.updateStatus(req.params.id, status);

      if (!agent) {
        const response: ApiResponse = {
          success: false,
          error: 'Agent not found',
        };
        return res.status(404).json(response);
      }

      broadcast({
        type: 'agent:status_changed',
        payload: agent,
        timestamp: Date.now(),
      });

      const response: ApiResponse<Agent> = {
        success: true,
        data: agent,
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

  // DELETE /api/agents/:id - Unregister an agent
  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const deleted = await agentStore.delete(req.params.id);

      if (!deleted) {
        const response: ApiResponse = {
          success: false,
          error: 'Agent not found',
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

  return router;
}
