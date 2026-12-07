import { prisma } from './prisma';
import { Prisma } from '@prisma/client';

interface MemoryCacheEntry {
  value: unknown;
  expiresAt: number;
}

const memoryStore = new Map<string, MemoryCacheEntry>();

export const systemCache = {
  async get<T>(key: string): Promise<T | null> {
    const now = Date.now();
    const local = memoryStore.get(key);
    if (local && local.expiresAt > now) {
      return local.value as T;
    }
    if (local) {
      memoryStore.delete(key);
    }

    try {
      const dbEntry = await prisma.systemCache.findUnique({ where: { key } });
      if (!dbEntry) return null;
      if (dbEntry.expiresAt.getTime() <= now) {
        await prisma.systemCache.delete({ where: { key } }).catch(() => undefined);
        return null;
      }
      memoryStore.set(key, {
        value: dbEntry.value,
        expiresAt: dbEntry.expiresAt.getTime(),
      });
      return dbEntry.value as T;
    } catch {
      return null;
    }
  },

  async set(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    const expiresAtMs = Date.now() + ttlSeconds * 1000;
    const expiresAtDate = new Date(expiresAtMs);
    memoryStore.set(key, { value, expiresAt: expiresAtMs });

    try {
      const jsonValue = value as Prisma.InputJsonValue;
      await prisma.systemCache.upsert({
        where: { key },
        update: { value: jsonValue, expiresAt: expiresAtDate },
        create: { key, value: jsonValue, expiresAt: expiresAtDate },
      });
    } catch {
      // Fallback to in-memory only if DB write temporarily fails
    }
  },

  async invalidate(prefixOrKey: string): Promise<void> {
    for (const key of memoryStore.keys()) {
      if (key === prefixOrKey || key.startsWith(prefixOrKey)) {
        memoryStore.delete(key);
      }
    }
    try {
      await prisma.systemCache.deleteMany({
        where: {
          key: {
            startsWith: prefixOrKey,
          },
        },
      });
    } catch {
      // Ignore cleanup failure
    }
  },
};
