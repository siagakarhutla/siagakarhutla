import { Router, Request, Response } from 'express';
import { verifyTokenAgainstDb } from '../middleware/auth.js';
import { realtimeBus } from '../services/realtimeBus.js';

export const eventsRouter = Router();

/**
 * GET /api/events/stream?token=<jwt>
 * Server-Sent Events (SSE) stream pushing instant `state_changed` notifications
 * to all connected Admin, TRC, and Reporter sessions whenever any mutation occurs.
 */
eventsRouter.get('/stream', async (req: Request, res: Response) => {
  const header = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const token = header?.startsWith('Bearer ') ? header.slice(7) : queryToken;

  if (!token) {
    res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });
    return;
  }

  try {
    const user = await verifyTokenAgainstDb(token);
    if (!user) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah kedaluwarsa.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const unsubscribe = realtimeBus.subscribe(res);
    req.on('close', () => {
      unsubscribe();
      res.end();
    });
  } catch (error) {
    console.error('SSE auth error:', error);
    res.status(500).json({ error: 'Gagal membuka koneksi pembaruan otomatis.' });
  }
});
