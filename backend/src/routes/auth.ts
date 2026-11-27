import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../services/prisma.js';
import { AuthenticatedRequest, requireAuth, signToken, UserRole } from '../middleware/auth.js';

export const authRouter = Router();

/** POST /api/auth/login */
authRouter.post('/login', async (req, res: Response) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      res.status(401).json({ error: 'Email atau kata sandi salah.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Email atau kata sandi salah.' });
      return;
    }

    const payload = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      assignedPostId: user.assignedPostId,
    };
    const token = signToken(payload);

    res.json({
      token,
      user: payload,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan saat proses masuk.' });
  }
});

/** POST /api/auth/register (Citizens register as reporter role) */
authRouter.post('/register', async (req, res: Response) => {
  try {
    const { name, email, password } = req.body as { name?: string; email?: string; password?: string };
    if (!name || !email || !password) {
      res.status(400).json({ error: 'Nama, email, dan kata sandi wajib diisi.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (exists) {
      res.status(409).json({ error: 'Email sudah terdaftar di sistem.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'reporter',
      },
    });

    const payload = {
      userId: created.id,
      email: created.email,
      name: created.name,
      role: created.role as UserRole,
      assignedPostId: created.assignedPostId,
    };
    const token = signToken(payload);

    res.status(201).json({ token, user: payload });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Gagal mendaftarkan akun baru.' });
  }
});

/** GET /api/auth/me */
authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

/** GET /api/auth/responders */
authRouter.get('/responders', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  const responders = await prisma.user.findMany({
    where: { role: 'responder' },
    select: { id: true, name: true, email: true, assignedPostId: true },
  });
  res.json({ responders });
});
