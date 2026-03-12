import { FileStore } from './file.js';
import { TaskStore } from './tasks.js';
import { AgentStore } from './agents.js';
import { BoardStore } from './boards.js';
import { Config } from '../types/index.js';

const DEFAULT_CONFIG: Config = {
  port: 3001,
  dataDir: './data',
  wsEnabled: true,
};

export interface Store {
  tasks: TaskStore;
  agents: AgentStore;
  boards: BoardStore;
  config: Config;
}

export function createStore(dataDir: string = './data'): Store {
  const fileStore = new FileStore({ dataDir });

  return {
    tasks: new TaskStore(fileStore),
    agents: new AgentStore(fileStore),
    boards: new BoardStore(fileStore),
    config: { ...DEFAULT_CONFIG, dataDir },
  };
}
