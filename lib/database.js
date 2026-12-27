import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

let connection;
const pgParameters=sql=>{let i=0;return sql.replace(/\?/g,()=>'$'+(++i));};
function sqliteAdapter(handle) {
  return {
    kind:'sqlite',
    async query(sql,args=[]) {return handle.prepare(sql).all(...args);},
    async transaction(fn) {
      handle.exec('BEGIN IMMEDIATE');
      try {const result=await fn(sqliteAdapter(handle));handle.exec('COMMIT');return result;}
      catch(e){handle.exec('ROLLBACK');throw e;}
    },
    async close(){handle.close();}
  };
}
function postgresAdapter(client,kind) {
  const query=kind==='pglite'
    ? async (sql,args=[]) => (await client.query(pgParameters(sql),args)).rows
    : async (sql,args=[]) => Array.from(await client.unsafe(pgParameters(sql),args));
  return {
    kind,query,
    async transaction(fn) {
      if(kind==='pglite') return client.transaction(tx=>fn(postgresAdapter(tx,kind)));
      return client.begin(tx=>fn(postgresAdapter(tx,kind)));
    },
    async close(){if(kind==='pglite') await client.close(); else await client.end();}
  };
}
export async function database() {
  if(connection) return connection;
  connection=(async()=>{
    if(process.env.TWIGGY_PGLITE==='1') {
      const {PGlite}=await import('@electric-sql/pglite');
      return postgresAdapter(new PGlite(), 'pglite');
    }
    if(process.env.DATABASE_URL && process.env.TWIGGY_MEMORY!=='1') {
      const {default:postgres}=await import('postgres');
      return postgresAdapter(postgres(process.env.DATABASE_URL,{max:5,prepare:false}),'postgres');
    }
    const dir=join(process.cwd(),'work','db');
    if(process.env.TWIGGY_MEMORY==='1') return sqliteAdapter(new DatabaseSync(':memory:'));
    mkdirSync(dir,{recursive:true});
    return sqliteAdapter(new DatabaseSync(process.env.TWIGGY_DB_PATH || join(dir,'twiggy.sqlite')));
  })();
  try {return await connection;} catch(e){connection=undefined;throw e;}
}
export async function migrate(db) {
  const id=db.kind==='sqlite'?'INTEGER PRIMARY KEY AUTOINCREMENT':'BIGSERIAL PRIMARY KEY';
  const statements=[
    'CREATE TABLE IF NOT EXISTS restaurants (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS dishes (id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL, data TEXT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS dishes_restaurant ON dishes(restaurant_id)',
    'CREATE TABLE IF NOT EXISTS cart (dish_id TEXT PRIMARY KEY, quantity INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY, data TEXT NOT NULL)',
    `CREATE TABLE IF NOT EXISTS addresses (id ${id}, data TEXT NOT NULL)`,
    'CREATE TABLE IF NOT EXISTS address_selection (id INTEGER PRIMARY KEY, address_id BIGINT)',
    `CREATE TABLE IF NOT EXISTS previews (id ${id}, summary TEXT NOT NULL, created BIGINT NOT NULL, used INTEGER DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS orders (id ${id}, summary TEXT NOT NULL, created BIGINT NOT NULL, cancelled INTEGER DEFAULT 0)`,
    'CREATE TABLE IF NOT EXISTS twiggy_users (id TEXT PRIMARY KEY, profile TEXT NOT NULL, created_at BIGINT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS twiggy_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS twiggy_tokens_user ON twiggy_tokens(user_id)',
    'CREATE TABLE IF NOT EXISTS user_profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS user_cart (user_id TEXT NOT NULL, dish_id TEXT NOT NULL, quantity INTEGER NOT NULL, PRIMARY KEY(user_id,dish_id))',
    `CREATE TABLE IF NOT EXISTS user_addresses (id ${id}, user_id TEXT NOT NULL, data TEXT NOT NULL)`,
    'CREATE INDEX IF NOT EXISTS user_addresses_owner ON user_addresses(user_id)',
    'CREATE TABLE IF NOT EXISTS user_address_selection (user_id TEXT PRIMARY KEY, address_id BIGINT)',
    `CREATE TABLE IF NOT EXISTS user_previews (id ${id}, user_id TEXT NOT NULL, summary TEXT NOT NULL, created BIGINT NOT NULL, used INTEGER DEFAULT 0, confirmation_hash TEXT)`,
    'CREATE INDEX IF NOT EXISTS user_previews_owner ON user_previews(user_id,id)',
    'CREATE UNIQUE INDEX IF NOT EXISTS user_previews_confirmation_hash ON user_previews(confirmation_hash)',
    `CREATE TABLE IF NOT EXISTS user_orders (id ${id}, user_id TEXT NOT NULL, summary TEXT NOT NULL, created BIGINT NOT NULL, cancelled INTEGER DEFAULT 0)`,
    'CREATE INDEX IF NOT EXISTS user_orders_owner ON user_orders(user_id,id)'
  ];
  for(const sql of statements) await db.query(sql);
}
