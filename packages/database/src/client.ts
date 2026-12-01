import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';

function resolveDatabaseUrl(): string | undefined {
  const envUrl = process.env.DATABASE_URL;

  // Nếu là cơ sở dữ liệu PostgreSQL từ Supabase / Neon, sử dụng trực tiếp
  if (envUrl && (envUrl.startsWith('postgresql://') || envUrl.startsWith('postgres://'))) {
    return envUrl;
  }

  const prismaDirCandidates = [
    path.resolve(process.cwd(), 'packages/database/prisma'),
    path.resolve(process.cwd(), '../../packages/database/prisma'),
    path.resolve(process.cwd(), '../database/prisma'),
    path.resolve(process.cwd(), 'prisma'),
  ];

  // Nếu DATABASE_URL chỉ định file SQLite riêng (ví dụ file:./test.db cho kiểm thử độc lập)
  if (envUrl && envUrl.startsWith('file:')) {
    const rawFile = envUrl.slice('file:'.length);
    const isDefaultDevDb = rawFile === './dev.db' || rawFile === 'dev.db';
    if (!isDefaultDevDb) {
      if (path.isAbsolute(rawFile)) {
        return `file:${rawFile.replace(/\\/g, '/')}`;
      }
      for (const dir of prismaDirCandidates) {
        if (fs.existsSync(dir)) {
          return `file:${path.resolve(dir, rawFile).replace(/\\/g, '/')}`;
        }
      }
      return envUrl;
    }
  }

  // Mặc định SQLite local development: quét tìm file dev.db ở các vị trí khả dĩ trong monorepo
  const possiblePaths = [
    ...prismaDirCandidates.map((dir) => path.resolve(dir, 'dev.db')),
    path.resolve(process.cwd(), 'dev.db'),
  ];

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      const normalizedPath = p.replace(/\\/g, '/');
      return `file:${normalizedPath}`;
    }
  }

  return envUrl;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const dbUrl = resolveDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: dbUrl
      ? {
          db: {
            url: dbUrl,
          },
        }
      : undefined,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export * from '@prisma/client';
