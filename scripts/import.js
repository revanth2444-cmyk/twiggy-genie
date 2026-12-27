import { migrateDatabase, importData } from '../lib/store.js';
const db=await migrateDatabase();
console.log(await importData(db));
await db.close();
