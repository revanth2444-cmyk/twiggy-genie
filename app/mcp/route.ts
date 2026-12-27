import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { tools, outputs, callTool } from '../../lib/tools.js';
import { z } from 'zod';
import { authenticateBearer, withUser } from '../../lib/auth.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Stateless MCP transport with bearer-authenticated, per-request user context.
export async function POST(request: Request) {
  const userId = await authenticateBearer(request);
  if (!userId) return Response.json({ error:'A valid bearer token is required.' }, { status:401, headers:{'WWW-Authenticate':'Bearer'} });
  return withUser(userId, async () => {
  const server = new McpServer({ name:'twiggy-genie-local', version:'1.0.0' });
  for (const [name,tool] of Object.entries(tools)) {
    server.registerTool(name,{ description:tool.description, inputSchema:tool.schema as z.ZodType<Record<string,unknown>>, outputSchema:z.object({result:outputs[name as keyof typeof outputs]}) },async (args: Record<string,unknown>) => {
      try {
        const result = await withUser(userId, () => callTool(name,args));
        return { content:[{ type:'text' as const, text:JSON.stringify(result) }], structuredContent:{ result } };
      } catch (e) { return { isError:true, content:[{ type:'text' as const, text:e instanceof Error ? e.message : 'Tool failed' }] }; }
    });
  }
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse:true });
  await server.connect(transport);
  return transport.handleRequest(request);
  });
}
