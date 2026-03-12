import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';
import { WSMessage } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface WSClient {
  id: string;
  socket: WebSocket;
  subscriptions: Set<string>;
}

export class WSManager {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, WSClient> = new Map();
  private clientIdCounter = 0;

  start(server: Server, path: string = '/ws'): void {
    this.wss = new WebSocketServer({ server, path });

    this.wss.on('connection', (socket, req) => {
      const clientId = `client_${++this.clientIdCounter}`;
      const client: WSClient = {
        id: clientId,
        socket,
        subscriptions: new Set(['*']), // Default subscription
      };

      this.clients.set(clientId, client);
      logger.info('WebSocket client connected', { clientId });

      // Send welcome message
      this.sendToClient(socket, {
        type: 'task:created',
        payload: { message: 'Connected to TaskHub' },
        timestamp: Date.now(),
      });

      socket.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          logger.error('Failed to parse WebSocket message', { error });
        }
      });

      socket.on('close', () => {
        this.clients.delete(clientId);
        logger.info('WebSocket client disconnected', { clientId });
      });

      socket.on('error', (error) => {
        logger.error('WebSocket error', { clientId, error });
      });
    });

    logger.info('WebSocket server started', { path });
  }

  private handleMessage(clientId: string, message: Record<string, unknown>): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    const { type, payload } = message;

    switch (type) {
      case 'subscribe':
        if (Array.isArray(payload)) {
          payload.forEach((topic) => client.subscriptions.add(topic));
        }
        break;

      case 'unsubscribe':
        if (Array.isArray(payload)) {
          payload.forEach((topic) => client.subscriptions.delete(topic));
        }
        break;

      case 'ping':
        this.sendToClient(client.socket, {
          type: 'task:created',
          payload: { message: 'pong' },
          timestamp: Date.now(),
        });
        break;

      default:
        logger.debug('Unknown WebSocket message type', { type });
    }
  }

  private sendToClient(socket: WebSocket, message: WSMessage): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  }

  broadcast(message: WSMessage): void {
    const messageType = message.type;

    for (const client of this.clients.values()) {
      // Send if subscribed to this type or subscribed to all
      if (client.subscriptions.has('*') || client.subscriptions.has(messageType)) {
        this.sendToClient(client.socket, message);
      }
    }
  }

  broadcastToTopic(topic: string, message: WSMessage): void {
    for (const client of this.clients.values()) {
      if (client.subscriptions.has(topic) || client.subscriptions.has('*')) {
        this.sendToClient(client.socket, message);
      }
    }
  }

  getClientCount(): number {
    return this.clients.size;
  }

  close(): void {
    if (this.wss) {
      this.wss.close();
      this.wss = null;
      this.clients.clear();
      logger.info('WebSocket server closed');
    }
  }
}

export const createWSManager = (): WSManager => {
  return new WSManager();
};
