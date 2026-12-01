import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';

export function resolveDatabaseUrl(
  envUrl: string | undefined = process.env.DATABASE_URL,
  cwd: string = process.cwd()
): string | undefined {
  // Nếu là cơ sở dữ liệu PostgreSQL từ Supabase / Neon, sử dụng trực tiếp
  if (envUrl && (envUrl.startsWith('postgresql://') || envUrl.startsWith('postgres://'))) {
    return envUrl;
  }

  const prismaDirCandidates = [
    path.resolve(cwd, 'packages/database/prisma'),
    path.resolve(cwd, '../../packages/database/prisma'),
    path.resolve(cwd, '../database/prisma'),
    path.resolve(cwd, 'prisma'),
  ];

  // Nếu DATABASE_URL chỉ định file SQLite
  if (envUrl && envUrl.startsWith('file:')) {
    const rawFile = envUrl.slice('file:'.length);
    if (path.isAbsolute(rawFile)) {
      return `file:${rawFile.replace(/\\/g, '/')}`;
    }

    // 1. Ưu tiên đường dẫn tương đối trực tiếp theo cwd (VD: apps/web/.env -> file:../../packages/database/prisma/dev.db)
    const directFromCwd = path.resolve(cwd, rawFile);
    if (fs.existsSync(directFromCwd)) {
      return `file:${directFromCwd.replace(/\\/g, '/')}`;
    }

    // 2. Nếu là tên file đơn giản như ./test.db hoặc ./dev.db, tìm trong thư mục prisma của monorepo
    const fileName = path.basename(rawFile);
    for (const dir of prismaDirCandidates) {
      const candidate = path.resolve(dir, fileName);
      if (fs.existsSync(candidate)) {
        return `file:${candidate.replace(/\\/g, '/')}`;
      }
    }

    // 3. Nếu file chưa tồn tại (VD: test.db lần đầu tạo), đặt vào thư mục prisma hợp lệ đầu tiên
    for (const dir of prismaDirCandidates) {
      if (fs.existsSync(dir)) {
        return `file:${path.resolve(dir, fileName).replace(/\\/g, '/')}`;
      }
    }

    return envUrl;
  }

  // Fallback mặc định SQLite local development: quét tìm file dev.db trong monorepo
  const possiblePaths = [
    ...prismaDirCandidates.map((dir) => path.resolve(dir, 'dev.db')),
    path.resolve(cwd, 'dev.db'),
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
