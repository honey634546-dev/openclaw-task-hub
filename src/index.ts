import express from 'express';
import { createServer } from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createStore, Store } from './store/index.js';
import { createTaskRouter } from './api/tasks.js';
import { createAgentRouter } from './api/agents.js';
import { createBoardRouter } from './api/boards.js';
import { createWSManager, WSManager } from './ws/index.js';
import { logger } from './utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

interface AppDeps {
  store: Store;
  wsManager: WSManager;
}

function createApp(deps: AppDeps): express.Application {
  const { store, wsManager } = deps;
  const app = express();

  // Middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // CORS headers
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, X-Actor');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // API Routes
  const broadcast = (msg: Parameters<typeof wsManager.broadcast>[0]) => {
    wsManager.broadcast(msg);
  };

  app.use('/api/tasks', createTaskRouter({ taskStore: store.tasks, agentStore: store.agents, broadcast }));
  app.use('/api/agents', createAgentRouter({ agentStore: store.agents, broadcast }));
  app.use('/api/boards', createBoardRouter({ boardStore: store.boards, broadcast }));

  // Health check
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      clients: wsManager.getClientCount(),
      timestamp: Date.now(),
    });
  });

  // Serve static files from public directory
  app.use(express.static(join(__dirname, '../public')));

  return app;
}

async function main(): Promise<void> {
  // Default to ~/.openclaw/task for data storage
  const defaultDataDir = process.env.HOME
    ? join(process.env.HOME, '.openclaw', 'task')
    : join(__dirname, '../data');
  const dataDir = process.env.DATA_DIR || defaultDataDir;
  const port = parseInt(process.env.PORT || '3001', 10);

  logger.info('Starting TaskHub server', { port, dataDir });

  // Initialize store
  const store = createStore(dataDir);

  // Initialize WebSocket manager
  const wsManager = createWSManager();

  // Create Express app
  const app = createApp({ store, wsManager });

  // Create HTTP server
  const server = createServer(app);

  // Start WebSocket server
  wsManager.start(server, '/ws');

  // Start HTTP server
  server.listen(port, () => {
    logger.info('TaskHub server started', { port });
    logger.info(`WebSocket available at ws://localhost:${port}/ws`);
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down...');
    wsManager.close();
    server.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });
  });
}

main().catch((error) => {
  logger.error('Failed to start server', { error });
  process.exit(1);
});
