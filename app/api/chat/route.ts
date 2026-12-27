import { respond } from '../../../lib/genie.js';
import { generate } from '../../../lib/provider.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(request: Request) {
  let body;
  try { body=await request.json(); } catch { return Response.json({error:'Invalid request'},{status:400}); }
  const text=String(body.text || '').slice(0,2000);
  const stream=new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder=new TextEncoder();
      const emit=(event: unknown)=>controller.enqueue(encoder.encode('data: '+JSON.stringify(event)+'\n\n'));
      try {
        let result;
        if(process.env.LLM_API_KEY && !/^(yes|confirm|place order|yes confirm|confirm additional amount|approve additional amount|yes confirm additional amount|no|no thanks|cancel|do not place|don't place)[.! ]*$/i.test(text.trim())) {
          result=await generate(text,body.history,body.state || {},emit);
        } else {
          result=await respond(text,body.state || {});
          for(const t of result.trace) emit({type:'tool',...t});
          emit({type:'delta',text:result.message});
        }
        emit({type:'done',result});
      } catch(e) { emit({type:'error',message:e instanceof Error ? e.message : 'Chat failed'}); }
      finally { controller.close(); }
    }
  });
  return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache'}});
}
