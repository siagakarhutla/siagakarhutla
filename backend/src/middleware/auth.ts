import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../services/prisma.js';

export type UserRole = 'admin' | 'responder' | 'reporter';

export interface AuthPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  assignedPostId: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthPayload;
}

const JWT_SECRET = process.env.JWT_SECRET || 'siagakarhutla-dev-secret-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
}

export async function verifyTokenAgainstDb(token: string): Promise<AuthPayload | null> {
  let decoded: AuthPayload;
  try {
    decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
  } catch {
    return null;
  }

  if (!decoded || typeof decoded.userId !== 'string' || !decoded.userId.trim()) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      assignedPostId: true,
    },
  });

  if (!user) return null;

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role as UserRole,
    assignedPostId: user.assignedPostId,
  };
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });
    return;
  }

  const token = header.slice(7);
  let decoded: AuthPayload;
  try {
    decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
  } catch {
    res.status(401).json({ error: 'Sesi tidak valid atau telah kedaluwarsa.' });
    return;
  }

  if (!decoded || typeof decoded.userId !== 'string' || !decoded.userId.trim()) {
    res.status(401).json({ error: 'Sesi tidak valid atau akun telah diperbarui. Silakan login ulang.' });
    return;
  }

  try {
    // Verify that the JWT user still exists in the database (e.g., after DB reset/re-seed or account deletion)
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        assignedPostId: true,
      },
    });

    if (!user) {
      res.status(401).json({ error: 'Sesi tidak valid atau akun telah diperbarui. Silakan login ulang.' });
      return;
    }

    // Synchronize the latest user fields from DB to avoid stale JWT claims
    req.user = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      assignedPostId: user.assignedPostId,
    };
    next();
  } catch (error) {
    console.error('Auth user verification error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi sesi pengguna.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
      return;
    }
    next();
  };
}
