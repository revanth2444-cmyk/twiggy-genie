import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomBytes } from 'node:crypto';
import { database, migrate } from './database.js';

const context = new AsyncLocalStorage();
export const DEFAULT_USER_ID = 'local-demo';
export const currentUserId = () => context.getStore()?.userId || DEFAULT_USER_ID;
export const withUser = (userId, fn) => context.run({ userId }, fn);
const digest = value => createHash('sha256').update(value).digest('hex');
let schemaReady;
async function ensureSchema() {
  if (!schemaReady) schemaReady = database().then(migrate).catch(error => { schemaReady = undefined; throw error; });
  return schemaReady;
}

export async function createEvaluationToken(profile) {
  await ensureSchema();
  const db = await database();
  const userId = `eval_${randomBytes(16).toString('hex')}`;
  const token = `tgw_${randomBytes(32).toString('base64url')}`;
  const tokenHash = digest(token);
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  await db.transaction(async tx => {
    await tx.query('INSERT INTO twiggy_users(id,profile,created_at) VALUES (?,?,?)', [userId, JSON.stringify(profile), Date.now()]);
    await tx.query('INSERT INTO twiggy_tokens(token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)', [tokenHash,userId,expiresAt,Date.now()]);
  });
  return { token, userId, expiresAt };
}

export async function authenticateBearer(request) {
  const header = request.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+([A-Za-z0-9_-]{20,})$/i);
  if (!match) return null;
  const tokenHash = digest(match[1]);
  await ensureSchema();
  const db = await database();
  const [row] = await db.query('SELECT user_id,expires_at FROM twiggy_tokens WHERE token_hash=?', [tokenHash]);
  if (!row || Number(row.expires_at) <= Date.now()) return null;
  return String(row.user_id);
}
