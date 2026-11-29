import { loadEnvConfig } from '@next/env';

/** Read-only connectivity diagnostic. Never reads or changes passwords. */
async function main() {
  loadEnvConfig(process.cwd());
  const { PrismaClient } = await import('@prisma/client');
  const source = new URL(process.env.DATABASE_URL || '');
  source.searchParams.set('connect_timeout', '8');
  source.searchParams.set('pool_timeout', '8');
  source.searchParams.set('connection_limit', '1');
  const prisma = new PrismaClient({ datasourceUrl: source.toString(), log: [] });
  const timeout = setTimeout(() => { console.error('Authentication database connection timed out. No credentials were checked or changed.'); process.exit(1); }, 18000);
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('Authentication database is reachable.');
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : 'connection unavailable';
    console.error('Authentication database check failed:', code);
    process.exitCode = 1;
  } finally { clearTimeout(timeout); await prisma.$disconnect(); }
}
main().catch(() => { console.error('Authentication database check could not start.'); process.exitCode = 1; });
