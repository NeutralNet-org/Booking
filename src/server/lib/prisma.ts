import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

declare global {
  // eslint-disable-next-line no-var
  var __bwc_prisma__: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  const baseClient = new PrismaClient({
    log: process.env.NODE_ENV === 'test' ? ['error'] : ['warn', 'error'],
  });

  // Auto-retry transient Neon serverless cold-starts & socket resets using Prisma 6 $extends
  const extended = baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          for (let attempt = 1; attempt <= 4; attempt++) {
            try {
              return await query(args);
            } catch (err: unknown) {
              const code = (err as { code?: string })?.code;
              const name = (err as { name?: string })?.name || '';
              const message = (err as { message?: string })?.message || '';
              const isTransient =
                code === 'P1001' ||
                code === 'P1017' ||
                code === 'P2024' ||
                name.includes('PrismaClientInitializationError') ||
                message.includes('Server has closed the connection') ||
                message.includes("Can't reach database server") ||
                message.includes('Timed out fetching a new connection') ||
                message.includes('ConnectionReset');

              if (!isTransient || attempt === 4) {
                throw err;
              }
              await new Promise((r) => setTimeout(r, 800 * attempt));
            }
          }
        },
      },
    },
  });

  return extended as unknown as PrismaClient;
}

export const prisma: PrismaClient = global.__bwc_prisma__ || createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  global.__bwc_prisma__ = prisma;
}
