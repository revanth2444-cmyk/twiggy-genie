import { db } from '../../../lib/store.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const [row]=await (await db()).query('SELECT count(*) AS n FROM restaurants');
    return Response.json({app:'ok',database:'ok',restaurants:Number(row.n)});
  } catch { return Response.json({app:'ok',database:'unavailable'},{status:503}); }
}
