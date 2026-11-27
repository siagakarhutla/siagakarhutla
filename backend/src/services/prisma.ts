import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

/**
 * Enable SQLite WAL mode and busy_timeout to prevent SQLITE_BUSY under concurrent requests.
 */
export async function initDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
  await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
}
