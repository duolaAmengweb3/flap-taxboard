import { WebSocketServer, WebSocket, RawData } from 'ws';
import type { ServerMessage, ClientMessage, FilterOptions, Token, AddressStats } from './types';
import type { DataStore } from './data-store';

interface Client {
  ws: WebSocket;
  filters?: FilterOptions;
}

export class WSServer {
  private wss: WebSocketServer;
  private clients: Set<Client> = new Set();
  private dataStore: DataStore;

  constructor(port: number, dataStore: DataStore) {
    this.dataStore = dataStore;
    this.wss = new WebSocketServer({ port });

    this.wss.on('connection', (ws) => {
      const client: Client = { ws };
      this.clients.add(client);
      console.log(`[WSServer] Client connected. Total clients: ${this.clients.size}`);

      ws.on('message', (data) => {
        this.handleMessage(client, data);
      });

      ws.on('close', () => {
        this.clients.delete(client);
        console.log(`[WSServer] Client disconnected. Total clients: ${this.clients.size}`);
      });

      ws.on('error', (error) => {
        console.error('[WSServer] Client error:', error);
        this.clients.delete(client);
      });

      // Send initial snapshot
      this.sendSnapshot(client);
    });

    console.log(`[WSServer] WebSocket server listening on port ${port}`);
  }

  private handleMessage(client: Client, data: RawData) {
    try {
      const message: ClientMessage = JSON.parse(data.toString());

      switch (message.type) {
        case 'subscribe':
          client.filters = message.filters;
          this.sendSnapshot(client);
          break;

        case 'get_snapshot':
          this.sendSnapshot(client);
          break;

        default:
          console.warn('[WSServer] Unknown message type:', message);
      }
    } catch (error) {
      console.error('[WSServer] Failed to parse message:', error);
    }
  }

  private sendSnapshot(client: Client) {
    const tokens = this.dataStore.getTokens(client.filters);
    const leaderboard = this.dataStore.getLeaderboard();

    console.log(`[WSServer] Sending snapshot: ${tokens.length} tokens, ${leaderboard.length} leaderboard entries`);

    this.send(client.ws, {
      type: 'snapshot',
      data: { tokens, leaderboard },
    });
  }

  private send(ws: WebSocket, message: ServerMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  private shouldSendToClient(client: Client, token: Token): boolean {
    const filters = client.filters;
    if (!filters) return true;

    if (filters.taxRateMin !== undefined && token.taxRate < filters.taxRateMin) {
      return false;
    }
    if (filters.taxRateMax !== undefined && token.taxRate > filters.taxRateMax) {
      return false;
    }
    if (filters.createdAfter !== undefined && token.createdAt < filters.createdAfter) {
      return false;
    }
    if (filters.createdBefore !== undefined && token.createdAt > filters.createdBefore) {
      return false;
    }
    if (filters.hasBeneficiary !== undefined) {
      const hasBeneficiary = token.beneficiary !== '' &&
        token.beneficiary !== '0x0000000000000000000000000000000000000000';
      if (filters.hasBeneficiary !== hasBeneficiary) {
        return false;
      }
    }

    return true;
  }

  // Broadcast methods called by the main server
  broadcastTokenCreated(token: Token) {
    console.log(`[WSServer] Broadcasting token_created: ${token.symbol} to ${this.clients.size} clients`);
    Array.from(this.clients).forEach((client) => {
      if (this.shouldSendToClient(client, token)) {
        this.send(client.ws, {
          type: 'token_created',
          data: token,
        });
      }
    });
  }

  broadcastTokenTraded(data: { token: string; volume: string; tax: string; isBuy: boolean }) {
    const message: ServerMessage = {
      type: 'token_traded',
      data,
    };

    Array.from(this.clients).forEach((client) => {
      this.send(client.ws, message);
    });
  }

  broadcastTaxSet(data: { token: string; taxRate: number; beneficiary: string }) {
    const message: ServerMessage = {
      type: 'tax_set',
      data,
    };

    Array.from(this.clients).forEach((client) => {
      this.send(client.ws, message);
    });
  }

  broadcastLeaderboardUpdate(leaderboard: AddressStats[]) {
    // Throttle leaderboard updates - send at most every 5 seconds
    // For now, just include in snapshots
  }

  close() {
    this.wss.close();
    console.log('[WSServer] Server closed');
  }
}
