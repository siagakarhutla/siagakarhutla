import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Response, NextFunction } from 'express';

vi.mock('../src/services/prisma.js', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

import { prisma } from '../src/services/prisma.js';
import {
  requireAuth,
  requireRole,
  signToken,
  type AuthenticatedRequest,
  type AuthPayload,
} from '../src/middleware/auth.js';

function createMockResponse() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status: vi.fn().mockImplementation(function (this: { statusCode: number }, code: number) {
      this.statusCode = code;
      return this;
    }),
    json: vi.fn().mockImplementation(function (this: { body: unknown }, payload: unknown) {
      this.body = payload;
      return this;
    }),
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

describe('Auth Middleware (requireAuth & requireRole)', () => {
  const findUniqueMock = vi.mocked(prisma.user.findUnique);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects requests without Bearer token with 401', async () => {
    const req = { headers: {} } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.body).toEqual({ error: 'Token autentikasi tidak ditemukan.' });
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects requests with an invalid or tampered JWT with 401', async () => {
    const req = {
      headers: { authorization: 'Bearer invalid.jwt.token' },
    } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.body).toEqual({ error: 'Sesi tidak valid atau telah kedaluwarsa.' });
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when JWT is valid but userId no longer exists in database (e.g. post-reset/re-seed)', async () => {
    const stalePayload: AuthPayload = {
      userId: 'stale-cuid-before-reset',
      email: 'admin@siagakarhutla.id',
      name: 'Admin Lama',
      role: 'admin',
      assignedPostId: null,
    };
    const token = signToken(stalePayload);
    findUniqueMock.mockResolvedValue(null);

    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { id: 'stale-cuid-before-reset' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        assignedPostId: true,
      },
    });
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.body).toEqual({
      error: 'Sesi tidak valid atau akun telah diperbarui. Silakan login ulang.',
    });
    expect(req.user).toBeUndefined();
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next() and synchronizes latest user fields from DB onto req.user', async () => {
    const initialPayload: AuthPayload = {
      userId: 'user-cuid-1',
      email: 'old@siagakarhutla.id',
      name: 'Old Name',
      role: 'reporter',
      assignedPostId: null,
    };
    const token = signToken(initialPayload);
    findUniqueMock.mockResolvedValue({
      id: 'user-cuid-1',
      email: 'trc.tretes@siagakarhutla.id',
      name: 'Regu TRC Lawang',
      role: 'responder',
      assignedPostId: 'LWG-00',
    } as never);

    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual({
      userId: 'user-cuid-1',
      email: 'trc.tretes@siagakarhutla.id',
      name: 'Regu TRC Lawang',
      role: 'responder',
      assignedPostId: 'LWG-00',
    });
  });

  it('returns 500 when Prisma throws an unexpected database error', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = signToken({
      userId: 'user-cuid-2',
      email: 'admin@siagakarhutla.id',
      name: 'Admin',
      role: 'admin',
      assignedPostId: null,
    });
    findUniqueMock.mockRejectedValue(new Error('SQLITE_CANTOPEN'));

    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.body).toEqual({ error: 'Terjadi kesalahan saat memverifikasi sesi pengguna.' });
    expect(next).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('enforces allowed roles in requireRole middleware', () => {
    const guard = requireRole('admin', 'responder');
    const res = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    const reporterReq = {
      user: {
        userId: 'u-1',
        email: 'reporter@siagakarhutla.id',
        name: 'Warga',
        role: 'reporter',
        assignedPostId: null,
      },
    } as AuthenticatedRequest;

    guard(reporterReq, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();

    const adminReq = {
      user: {
        userId: 'u-2',
        email: 'admin@siagakarhutla.id',
        name: 'Admin',
        role: 'admin',
        assignedPostId: null,
      },
    } as AuthenticatedRequest;
    const resOk = createMockResponse();
    guard(adminReq, resOk, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
