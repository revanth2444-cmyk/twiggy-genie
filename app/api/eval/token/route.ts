import { z } from 'zod';
import { createEvaluationToken } from '../../../../lib/auth.js';
import { normalize } from '../../../../lib/store.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const profileSchema = z.object({
  diet: z.enum(['veg','jain','eggetarian','nonveg']),
  allergens: z.array(z.string().trim().min(1).max(60)).max(30),
  city: z.string().trim().min(2).max(80),
  budget: z.number().finite().positive().max(100000)
}).strict();
const requestSchema = z.union([profileSchema, z.object({ profile:profileSchema }).strict()]);

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return Response.json({ error:'Request body must be valid JSON.' }, { status:400 }); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error:'Invalid evaluation profile.', details:parsed.error.flatten() }, { status:400 });
  try {
    const sourceProfile = 'profile' in parsed.data ? parsed.data.profile : parsed.data;
    const profile = { ...sourceProfile, allergens:[...new Set(sourceProfile.allergens.map(normalize).filter(Boolean))] };
    const issued = await createEvaluationToken(profile);
    return Response.json({ token:issued.token, accessToken:issued.token, access_token:issued.token, userId:issued.userId, tokenType:'Bearer', token_type:'Bearer', expiresIn:86400, expires_in:86400, expiresAt:new Date(issued.expiresAt).toISOString() }, { status:201, headers:{'Cache-Control':'no-store'} });
  } catch (error) {
    return Response.json({ error:error instanceof Error ? error.message : 'Could not create evaluation token.' }, { status:500 });
  }
}
