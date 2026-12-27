import { callTool } from '../../lib/tools.js';
import { cart, profile, saveProfile, orders, setQuantity, clearCart, search, menu, addresses, activeAddress, saveAddress, selectAddress, removeAddress, preferenceMemory } from '../../lib/store.js';
import { respond } from '../../lib/genie.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  const [c,p,o,a,active]=await Promise.all([cart(),profile(),orders(),addresses(),activeAddress()]);
  return Response.json({cart:c,profile:p,orders:o,addresses:a,activeAddress:active,memory:await preferenceMemory(o),assistantMode:process.env.LLM_API_KEY?'AI provider':'Local rule-based assistant'});
}
export async function POST(request: Request) {
  try {
    const b = await request.json();
    let result;
    switch (b.action) {
      case 'search': result = search(b.filters || {}); break;
      case 'menu': result = menu(b.id); break;
      case 'quantity': result = setQuantity(b.id,b.quantity); break;
      case 'clear': result = clearCart(); break;
      case 'profile': result = saveProfile(b.profile); break;
      case 'address_save': result = saveAddress(b.address); break;
      case 'address_select': result = selectAddress(b.id); break;
      case 'address_remove': result = removeAddress(b.id); break;
      case 'chat': result = respond(String(b.text || '').slice(0,2000),b.state || {}); break;
      case 'tool': result = callTool(b.name,b.args); break;
      default: throw Error('Unknown action');
    }
    return Response.json({ result:await result });
  } catch (e) { return Response.json({ error:e instanceof Error ? e.message : 'Request failed' },{ status:400 }); }
}
