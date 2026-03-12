import { v4 as uuidv4 } from 'uuid';
import { FileStore } from './file.js';
import { Agent } from '../types/index.js';
import { logger } from '../utils/logger.js';

const AGENTS_FILE = 'agents.json';

export class AgentStore {
  private store: FileStore;

  constructor(store: FileStore) {
    this.store = store;
  }

  private readAgents(): Agent[] {
    return this.store.read<Agent[]>(AGENTS_FILE, []);
  }

  private writeAgents(agents: Agent[]): void {
    this.store.write(AGENTS_FILE, agents);
  }

  async findAll(): Promise<Agent[]> {
    return this.readAgents();
  }

  async findById(id: string): Promise<Agent | undefined> {
    const agents = this.readAgents();
    return agents.find(a => a.id === id);
  }

  async findOnline(): Promise<Agent[]> {
    const agents = this.readAgents();
    return agents.filter(a => a.status === 'online');
  }

  async register(data: {
    id: string;
    name: string;
    role: string;
    capabilities?: string[];
  }): Promise<Agent> {
    const agents = this.readAgents();
    const existing = agents.find(a => a.id === data.id);

    if (existing) {
      // Update existing agent
      existing.name = data.name;
      existing.role = data.role;
      existing.capabilities = data.capabilities || existing.capabilities;
      existing.status = 'online';
      this.writeAgents(agents);
      logger.info('Agent updated', { agentId: data.id });
      return existing;
    }

    // Create new agent
    const agent: Agent = {
      id: data.id,
      name: data.name,
      role: data.role,
      status: 'online',
      currentTaskId: null,
      capabilities: data.capabilities || [],
      registeredAt: Date.now(),
    };

    agents.push(agent);
    this.writeAgents(agents);
    logger.info('Agent registered', { agentId: agent.id, name: agent.name });

    return agent;
  }

  async updateStatus(id: string, status: Agent['status']): Promise<Agent | null> {
    const agents = this.readAgents();
    const index = agents.findIndex(a => a.id === id);

    if (index === -1) {
      return null;
    }

    agents[index].status = status;
    this.writeAgents(agents);
    logger.info('Agent status updated', { agentId: id, status });

    return agents[index];
  }

  async setCurrentTask(agentId: string, taskId: string | null): Promise<Agent | null> {
    const agents = this.readAgents();
    const index = agents.findIndex(a => a.id === agentId);

    if (index === -1) {
      return null;
    }

    agents[index].currentTaskId = taskId;
    agents[index].status = taskId ? 'busy' : 'online';
    this.writeAgents(agents);
    logger.info('Agent current task updated', { agentId, taskId });

    return agents[index];
  }

  async delete(id: string): Promise<boolean> {
    const agents = this.readAgents();
    const index = agents.findIndex(a => a.id === id);

    if (index === -1) {
      return false;
    }

    agents.splice(index, 1);
    this.writeAgents(agents);
    logger.info('Agent deleted', { agentId: id });

    return true;
  }
}
