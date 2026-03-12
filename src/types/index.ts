// Task Status Types
export type TaskStatus =
  | 'created'
  | 'assigned'
  | 'analyzing'
  | 'waiting_review'
  | 'reviewing'
  | 'approved'
  | 'rejected'
  | 'modified'
  | 'executing'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'blocked';

export type Priority = 'low' | 'medium' | 'high';

// Task Interface
export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId: string | null;
  createdBy: string;
  boardId: string | null;
  parentTaskId: string | null;
  delegationChain: string[];
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
  logs: TaskLog[];
}

// Task Log Entry
export interface TaskLog {
  id: string;
  action: string;
  actor: string;
  timestamp: number;
  details?: Record<string, unknown>;
}

// Agent Interface
export interface Agent {
  id: string;
  name: string;
  role: string;
  status: 'online' | 'offline' | 'busy';
  currentTaskId: string | null;
  capabilities: string[];
  registeredAt: number;
}

// Board Interface
export interface Board {
  id: string;
  name: string;
  description: string;
  taskIds: string[];
  createdAt: number;
}

// Config Interface
export interface Config {
  port: number;
  dataDir: string;
  wsEnabled: boolean;
}

// WebSocket Message Types
export type WSMessageType =
  | 'task:created'
  | 'task:updated'
  | 'task:deleted'
  | 'task:assigned'
  | 'task:status_changed'
  | 'agent:registered'
  | 'agent:status_changed'
  | 'board:created'
  | 'error';

export interface WSMessage {
  type: WSMessageType;
  payload: unknown;
  timestamp: number;
}

// API Response Types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// Valid status transitions
export const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  created: ['assigned', 'blocked'],
  assigned: ['analyzing', 'blocked'],
  analyzing: ['waiting_review', 'blocked'],
  waiting_review: ['reviewing', 'modified'],
  reviewing: ['approved', 'rejected', 'modified'],
  approved: ['executing'],
  rejected: ['created', 'modified'],
  modified: ['assigned', 'analyzing'],
  executing: ['completed', 'partial', 'failed'],
  completed: [],
  partial: ['executing', 'completed'],
  failed: ['executing', 'created'],
  blocked: ['created', 'assigned'],
};

// Priority ordering for sorting
export const PRIORITY_ORDER: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};
