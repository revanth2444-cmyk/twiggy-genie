import { migrateDatabase } from '../lib/store.js';
const db=await migrateDatabase();
console.log('Database schema is up to date ('+db.kind+').');
await db.close();
