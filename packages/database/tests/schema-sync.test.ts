import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';

interface ParsedModel {
  name: string;
  fields: Record<string, string>;
  blockAttributes: string[];
}

function normalizeLine(line: string): string {
  return line
    .replace(/\/\/.*$/, '')
    .replace(/\(sort:\s*(?:Asc|Desc)\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePrismaModels(schemaSource: string): Record<string, ParsedModel> {
  const models: Record<string, ParsedModel> = {};
  const modelRegex = /model\s+(\w+)\s*\{([\s\S]*?)\}/g;

  for (const match of schemaSource.matchAll(modelRegex)) {
    const name = match[1];
    const body = match[2];
    const fields: Record<string, string> = {};
    const blockAttributes: string[] = [];

    for (const rawLine of body.split(/\r?\n/)) {
      const line = normalizeLine(rawLine);
      if (!line) continue;

      if (line.startsWith('@@')) {
        blockAttributes.push(line);
      } else {
        const spaceIdx = line.indexOf(' ');
        if (spaceIdx > 0) {
          const fieldName = line.slice(0, spaceIdx);
          const fieldDef = line.slice(spaceIdx + 1).trim();
          fields[fieldName] = fieldDef;
        }
      }
    }

    blockAttributes.sort();
    models[name] = { name, fields, blockAttributes };
  }

  return models;
}

describe('Prisma Schema Parity (SQLite vs PostgreSQL)', () => {
  const prismaDir = path.resolve(__dirname, '../prisma');
  const sqliteSource = fs.readFileSync(path.join(prismaDir, 'schema.prisma'), 'utf8');
  const postgresSource = fs.readFileSync(
    path.join(prismaDir, 'schema.postgresql.prisma'),
    'utf8'
  );

  it('khai báo đúng provider tương ứng cho SQLite và PostgreSQL', () => {
    expect(sqliteSource).toContain('provider = "sqlite"');
    expect(postgresSource).toContain('provider  = "postgresql"');
    expect(postgresSource).toContain('directUrl = env("DIRECT_URL")');
  });

  it('toàn bộ danh sách model, trường, quan hệ, unique và index khớp 100% giữa 2 schema', () => {
    const sqliteModels = parsePrismaModels(sqliteSource);
    const postgresModels = parsePrismaModels(postgresSource);

    const sqliteNames = Object.keys(sqliteModels).sort();
    const postgresNames = Object.keys(postgresModels).sort();

    expect(sqliteNames.length).toBeGreaterThanOrEqual(13);
    expect(postgresNames).toEqual(sqliteNames);

    for (const modelName of sqliteNames) {
      expect(postgresModels[modelName].fields, `Model ${modelName} fields mismatch`).toEqual(
        sqliteModels[modelName].fields
      );
      expect(
        postgresModels[modelName].blockAttributes,
        `Model ${modelName} block attributes/indexes mismatch`
      ).toEqual(sqliteModels[modelName].blockAttributes);
    }
  });
});
