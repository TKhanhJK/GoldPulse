import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbDir = path.resolve(__dirname, '../packages/database');

execSync('npx prisma db push --accept-data-loss --skip-generate', {
  cwd: dbDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: 'file:./test.db',
  },
});
