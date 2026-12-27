'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import FoodArt from './food-art';
import AddressBook from './address-book';
import OrderProgress from './order-progress';
import VoiceInput from './voice-input';
import { errorMessage, type WorkspaceData, type Restaurant, type Dish, type Profile, type Preview, type ChatMessage, type ChatResult, type AgentState, type ToolEvent, type StreamEvent, type Diet } from '../types/workspace';

const cities = ['Hyderabad','Bengaluru','Mumbai','Delhi','Chennai','Pune'];
const icons = {
  compass:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4-14-3 7-5 2 3-7 5-2Z',
  spark:'M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5 12 2Z',
  bag:'M4 8h16l-1 13H5L4 8Zm4 0V6a4 4 0 0 1 8 0v2',
  user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-8 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  search:'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 6 6',
  clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 3',
  arrow:'M4 12h15m-6-6 6 6-6 6'
};
function Icon({name,size=20}: {name:keyof typeof icons;size?:number}) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>; }
async function api<T=unknown>(action:string, data:Record<string,unknown>={}) : Promise<T> {
  const res = await fetch('/api',{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action,...data}) });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || 'Request failed');
  return body.result as T;
}
export default function Workspace() {
  const [tab,setTab] = useState('Discover'), [data,setData] = useState<WorkspaceData|null>(null), [restaurants,setRestaurants] = useState<Restaurant[]>([]), [selected,setSelected] = useState<Restaurant|null>(null), [dishes,setDishes] = useState<Dish[]>([]), [query,setQuery] = useState(''), [cuisine,setCuisine] = useState(''), [error,setError] = useState(''), [preview,setPreview] = useState<Preview|null>(null), [extra,setExtra] = useState(false);
  const [messages,setMessages] = useState<ChatMessage[]>([]), [input,setInput] = useState(''), [agentState,setAgentState] = useState<AgentState>({}), [busy,setBusy] = useState(false), [draft,setDraft] = useState<Profile|null>(null);
  async function refresh() { const r=await fetch('/api'); const d=await r.json() as WorkspaceData; setData(d); return d; }
  async function discover(filters:Record<string,unknown>={}) { const r=await api<Restaurant[]>('search',{filters}); setRestaurants(r); }
  useEffect(() => { fetch('/api').then(r=>r.json()).then((d:WorkspaceData) => { setData(d); setDraft(d.profile); return api<Restaurant[]>('search'); }).then(setRestaurants).catch(e=>setError(e.message)); },[]);
  useEffect(() => { if (tab !== 'Orders') return; const t=setInterval(()=>refresh().catch(()=>{}),10000); return ()=>clearInterval(t); },[tab]);
  async function run(fn:()=>unknown) { setError(''); try { await fn(); } catch(e) { setError(errorMessage(e)); } }
  async function openMenu(r:Restaurant) { setSelected(r); setDishes(await api<Dish[]>('menu',{id:r.id})); }
  async function add(id:string) { await api('tool',{name:'add_to_cart',args:{dishId:id,quantity:1}}); setPreview(null); await refresh(); }
  async function quantity(id:string,n:number) { await api('quantity',{id,quantity:n}); setPreview(null); await refresh(); }
  async function checkout() { const p=await api<Preview>('tool',{name:'preview_order'}); setPreview(p); setExtra(false); }
  async function confirm() { if(!preview) return; await api('tool',{name:'place_order',args:{confirmationId:preview.confirmationId,confirmed:true,extra}}); setPreview(null); await refresh(); setTab('Orders'); }
  async function send(text:string) {
    if (!text.trim() || busy) return;
    setMessages(m=>[...m,{role:'user',text}]); setInput(''); setBusy(true);
    try {
      const history=messages.map(m=>({role:m.role==='user'?'user':'assistant',content:m.text||m.message||''}));
      const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,state:agentState,history})});
      if(!response.ok || !response.body) throw Error('Chat is unavailable');
      const reader=response.body.getReader(), decoder=new TextDecoder();
      let buffer='', partial=''; const trace:ToolEvent[]=[]; let result:ChatResult|undefined;
      setMessages(m=>[...m,{role:'genie',message:'',trace:[]}]);
      while(true) {
        const {value,done}=await reader.read(); if(done) break;
        buffer+=decoder.decode(value,{stream:true});
        const frames=buffer.split('\n\n'); buffer=frames.pop() || '';
        for(const frame of frames) {
          if(!frame.startsWith('data: ')) continue;
          const event=JSON.parse(frame.slice(6)) as StreamEvent;
          if(event.type==='delta') partial+=event.text;
          if(event.type==='tool') {
            if(event.status==='running') trace.push({name:event.name,status:'running'});
            else { const last=trace.findLastIndex(t=>t.name===event.name&&t.status==='running'); if(last>=0) trace[last]={name:event.name,status:event.status}; else trace.push({name:event.name,status:event.status}); }
          }
          if(event.type==='error') throw Error(event.message);
          if(event.type==='done') result=event.result;
          const snapshot:ChatMessage={role:'genie',message:partial,trace:[...trace],...(result||{})};
          setMessages(m=>[...m.slice(0,-1),snapshot]);
        }
      }
      if(result) {setAgentState(result.state); if(result.preview) {setPreview(result.preview);setExtra(false);}}
      await refresh();
    }
    catch(e) { setError(errorMessage(e)); } finally {setBusy(false);}
  }
  const c=data?.cart, p=data?.profile;
  const categories=['All cuisines','South Indian','North Indian','Chinese','Italian','Biryani'];
  return <div className="shell min-h-screen">
    <header className="topbar"><div className="top-inner">
      <button className="brand" onClick={()=>setTab('Discover')}><span className="brand-mark"><Icon name="spark" size={25}/></span><span>Twiggy <b>Genie</b></span></button>
      <nav>{[['Discover','compass'],['Genie','spark'],['Orders','bag'],['Profile','user']].map(([n,i])=><button key={n} className={tab===n?'active':''} onClick={()=>{setTab(n);setSelected(null);setError('');}}><Icon name={i as keyof typeof icons} size={18}/>{n}</button>)}</nav>
      <button className="location" onClick={()=>setTab('Profile')}><Icon name="pin" size={17}/>{p?.city || 'Hyderabad'}</button>
    </div></header>
    <main className="layout">
      <section className="main-col">
        {error && <div className="notice" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
        {tab==='Discover' && <>
          <div className="hero"><div className="hero-copy"><div className="eyebrow light"><Icon name="spark" size={15}/> TWIGGY GENIE</div><h1>Good food,<br/><em>found faster.</em></h1><p>Discover delicious dishes or let Genie find a meal that fits your preferences.</p><button className="primary" onClick={()=>setTab('Genie')}><Icon name="spark" size={18}/> Ask Genie <Icon name="arrow" size={17}/></button><Link className="demo-link" href="/demo">Guided demo →</Link></div><FoodArt hero variant={0}/></div>
          <div className="section-head"><div><div className="eyebrow">EXPLORE THE MENU</div><h2>Discover restaurants</h2></div></div>
          <form className="search" onSubmit={e=>{e.preventDefault();run(async()=>{setSelected(null);await discover({query,cuisine:cuisine==='All cuisines'?'':cuisine});});}}><Icon name="search" size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search dishes or restaurants"/><button>Search</button></form>
          <div className="chips">{categories.map(x=><button key={x} className={(cuisine||'All cuisines')===x?'chosen':''} onClick={()=>run(async()=>{setCuisine(x);setSelected(null);await discover({cuisine:x==='All cuisines'?'':x,query});})}>{x}</button>)}</div>
          {!selected && Boolean(data?.memory.dishes.length) && <section className="memory-strip">
            <div className="eyebrow">FROM YOUR ORDERS</div><h3>Your usual picks</h3>
            <div className="chips">{data?.memory.dishes.map(({dish,restaurant})=><button key={dish.id} onClick={()=>run(()=>openMenu(restaurant))}>{dish.name} · {restaurant.name}</button>)}</div>
            {data?.memory.preferredSpice!=null && <small className="muted">Average spice in matching past orders · {data.memory.preferredSpice}/5</small>}
          </section>}
          {selected ? <div><button className="text-btn" onClick={()=>setSelected(null)}>← All restaurants</button><h2>{selected.name}</h2><p className="muted">{selected.cuisine} · {selected.city}</p><div className="dish-list">{dishes.map((d,i)=><article className="dish-row" key={d.id}><div className="mini-art"><FoodArt variant={i%4}/></div><div><b>{d.name}</b><div className="muted">{d.veg_type} · Spice {d.spice_level}/5 · ₹{d.price}</div><small>Allergens {d.allergens.length?d.allergens.join(', '):'unknown'}</small></div><button className="outline" onClick={()=>run(()=>add(d.id))}>+ Add</button></article>)}</div></div> :
          <div className="restaurant-grid">{restaurants.length===0 ? <p className="muted">No matching restaurants found. Try a different search or profile.</p> : restaurants.map((r,i)=><button className="restaurant-card" key={r.id} onClick={()=>run(()=>openMenu(r))}><div className={'card-art art-'+i%4}><FoodArt variant={i%4}/><span className="rating">★ {r.rating.toFixed(1)}</span></div><div className="card-body"><h3>{r.name}</h3><p>{r.cuisine} · {r.city}</p><div className="card-foot"><span><Icon name="clock" size={15}/> Est. {r.estimated_eta} min</span><Icon name="arrow" size={16}/></div></div></button>)}</div>}
        </>}
        {tab==='Genie' && <><div className="page-head"><div className="eyebrow">YOUR FOOD ASSISTANT</div><h1>Genie workspace</h1><p>Describe your meal, explore matches and review your cart.</p></div><div className="chat"><div className="bubble genie"><b>✦ Genie</b><p>Tell me what you’re craving. I’ll look for dishes that match your saved preferences.</p></div>{messages.map((m,i)=><div key={i} className={'bubble '+m.role}>{m.role==='genie' && <b>✦ Genie</b>}<p>{m.text || m.message}</p>{m.trace && m.trace.length>0 && <details><summary>Tool activity · {m.trace.length} calls</summary>{m.trace.map((t,j)=><div key={j}>{t.name} · {t.status}</div>)}</details>}{m.order && <div className="chat-order"><b>Order #{m.order.id} · {m.order.restaurant?.name}</b><OrderProgress status={m.order.status}/></div>}{m.menu?.map(d=><div className="choice" key={d.id}><span>{d.name} · ₹{d.price}<small>Spice {d.spice_level}/5 · Allergens {d.allergens.join(", ") || "unknown"}</small></span><button className="outline" onClick={()=>run(()=>add(d.id))}>+ Add</button></div>)}{(m.choices || m.alternatives)?.map(d=><div className="choice" key={d.id}><span>{d.name} · ₹{d.price}<small>{d.restaurant.name}</small></span><button className="outline" onClick={()=>run(()=>add(d.id))}>+ Add</button></div>)}</div>)}<div className="chips">{['Spicy food under 300','Find a light meal','Show cart'].map(x=><button key={x} onClick={()=>run(()=>send(x))}>{x}</button>)}</div></div><form className="search chat-input" onSubmit={e=>{e.preventDefault();run(()=>send(input));}}><input placeholder="Ask Genie about a meal…" value={input} onChange={e=>setInput(e.target.value)}/><VoiceInput onText={text=>setInput(old=>(old+' '+text).trim())}/><button disabled={busy}>Send</button></form><small className="muted">{data?.assistantMode || "Local rule-based assistant"}</small></>}
        {tab==='Profile' && draft && <><div className="page-head"><div className="eyebrow">PREFERENCES</div><h1>Your profile</h1><p>Set the preferences used for discovery and ordering.</p></div><form className="profile-form" onSubmit={e=>{e.preventDefault();run(async()=>{await api('profile',{profile:draft});await refresh();await discover();setTab('Discover');setSelected(null);});}}>
          <label>City<select value={draft.city} onChange={e=>setDraft({...draft,city:e.target.value})}>{cities.map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Diet<select value={draft.diet} onChange={e=>setDraft({...draft,diet:e.target.value as Diet})}>{['veg','nonveg','jain','eggetarian'].map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Allergens to avoid (comma separated)<input value={draft.allergens.join(',')} onChange={e=>setDraft({...draft,allergens:e.target.value.split(',')})}/></label>
          <label>Budget in ₹<input type="number" min="1" value={draft.budget} onChange={e=>setDraft({...draft,budget:Number(e.target.value)})}/></label><button className="primary">Save preferences</button></form><AddressBook addresses={data?.addresses} active={data?.activeAddress} city={p?.city || 'Hyderabad'} cities={cities} api={api} onChanged={async()=>{const d=await refresh();setDraft(d.profile);setPreview(null);setSelected(null);await discover();}}/></>}
        {tab==='Orders' && <><div className="page-head"><div className="eyebrow">YOUR ACTIVITY</div><h1>Order history</h1><p>Track your local order simulations.</p></div>{!data?.orders.length && <p className="muted">No orders yet.</p>}{data?.orders.map(o=><article className="order-card" key={o.id}><div className="choice"><h3>{o.restaurant?.name}</h3><span className="status">{o.status.replaceAll('_',' ')}</span></div><p>Order #{o.id} · ₹{o.total}</p><p className="muted">{o.items.map(d=>d.quantity+' × '+d.name).join(', ')}</p>{o.deliveryAddress && <p className="muted">Delivery to {o.deliveryAddress.label} · {o.deliveryAddress.street}</p>}<OrderProgress status={o.status}/>{['PLACED','ACCEPTED'].includes(o.status)&&<button className="outline" onClick={()=>run(async()=>{await api('tool',{name:'cancel_order',args:{orderId:o.id}});await refresh();})}>Cancel order</button>}</article>)}</>}
      </section>
      <aside className="cart-panel"><div className="cart-title"><span className="cart-icon"><Icon name="bag"/></span><div><div className="eyebrow">YOUR ORDER</div><h2>Live cart</h2></div><span className="count">{c?.items.reduce((s,d)=>s+d.quantity,0)||0}</span></div>
        {!c?.items.length ? <div className="empty"><div className="empty-art"><Icon name="bag" size={35}/></div><h3>Room for something good</h3><p>Your cart is empty. Explore a menu or ask Genie for a recommendation.</p><button className="outline" onClick={()=>setTab('Genie')}><Icon name="spark" size={16}/> Ask Genie</button></div> :
        <><h3>{c.restaurant?.name}</h3>{c.items.map(d=><div className="cart-item" key={d.id}><div><b>{d.name}</b><small>₹{d.price} each</small></div><div className="stepper"><button onClick={()=>run(()=>quantity(d.id,d.quantity-1))}>−</button>{d.quantity}<button onClick={()=>run(()=>quantity(d.id,d.quantity+1))}>+</button></div></div>)}
        <div className="totals"><div><span>Subtotal</span><b>₹{c.subtotal}</b></div><div><span>Delivery</span><b>₹{c.delivery}</b></div><div><span>Tax</span><b>₹{c.tax}</b></div><div className="total"><span>Total</span><b>₹{c.total}</b></div></div><p className="muted"><Icon name="clock" size={15}/> Estimated {c.eta} min · {c.distanceKm} km</p>{c.deliveryAddress && <p className="muted">Deliver to {c.deliveryAddress.label} · {c.deliveryAddress.street}</p>}
        {preview ? <div className="preview"><h3>Review order</h3><p>{preview.restaurant?.name}</p>{preview.items.map(d=><small key={d.id}>{d.quantity} × {d.name} · ₹{d.price} each · Allergens: {d.allergens.join(', ')||'unknown'}</small>)}<p>Diet: {p?.diet} · Total ₹{preview.total} · {preview.eta} min</p>{preview.additionalConfirmation&&<label><input type="checkbox" checked={extra} onChange={e=>setExtra(e.target.checked)}/> Confirm order above ₹2,000</label>}<button className="primary" disabled={preview.additionalConfirmation&&!extra} onClick={()=>run(confirm)}>Confirm order</button><button className="text-btn" onClick={()=>setPreview(null)}>Back</button></div> :
        <button className="primary full" onClick={()=>run(checkout)}>Review order <Icon name="arrow" size={17}/></button>}
        <button className="text-btn" onClick={()=>run(async()=>{await api('clear');setPreview(null);await refresh();})}>Clear cart</button></>}
        <div className="cart-note"><Icon name="spark" size={16}/> Preferences are checked when adding dishes.</div>
      </aside>
    </main><footer>Twiggy Genie · Local competition workspace</footer>
  </div>;
}
