import { Response } from 'express';

export interface RealtimeChangeEvent {
  reason: string;
  updatedAt: string;
}

/**
 * Lightweight in-memory Server-Sent Events (SSE) broadcast bus for single-instance
 * multi-user real-time synchronization across Admin, TRC, and Reporter sessions.
 */
class RealtimeBus {
  private clients = new Set<Response>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  public subscribe(res: Response): () => void {
    this.clients.add(res);
    this.ensureHeartbeat();

    // Send initial handshake event
    res.write(`event: connected\ndata: ${JSON.stringify({ connectedAt: new Date().toISOString() })}\n\n`);

    return () => {
      this.clients.delete(res);
      if (this.clients.size === 0 && this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
    };
  }

  public broadcast(reason: string): void {
    if (this.clients.size === 0) return;
    const payload: RealtimeChangeEvent = {
      reason,
      updatedAt: new Date().toISOString(),
    };
    const frame = `event: state_changed\ndata: ${JSON.stringify(payload)}\n\n`;

    for (const client of this.clients) {
      try {
        client.write(frame);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  private ensureHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        try {
          client.write(': ping\n\n');
        } catch {
          this.clients.delete(client);
        }
      }
    }, 25000);
    // Allow process to exit cleanly during tests
    this.heartbeatTimer.unref?.();
  }
}

export const realtimeBus = new RealtimeBus();
