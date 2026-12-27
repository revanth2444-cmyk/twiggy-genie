import { spawnSync } from 'node:child_process';
import { migrateDatabase, importData } from '../lib/store.js';

if (!process.env.DATABASE_URL || process.env.TWIGGY_MEMORY === '1' || process.env.TWIGGY_PGLITE === '1') {
  throw new Error('DATABASE_URL is required for Vercel. Configure a persistent PostgreSQL/Neon database; SQLite is not suitable for serverless persistence.');
}

const db = await migrateDatabase();
try {
  const imported = await importData(db);
  console.log(`Vercel database prepared: ${imported.restaurants} restaurants, ${imported.dishes} dishes (${db.kind}).`);
} finally {
  await db.close();
}

const result = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build', '--webpack'], {
  stdio: 'inherit',
  env: process.env,
  windowsHide: true
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
