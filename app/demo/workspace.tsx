'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { errorMessage, type WorkspaceData, type Restaurant, type Dish, type Preview, type Order, type ToolEvent } from '../../types/workspace';

async function request<T>(action:string, data:Record<string,unknown>={}):Promise<T> {
  const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
  const body=await response.json();
  if(!response.ok) throw Error(body.error || 'Request failed');
  return body.result as T;
}
export default function DemoWorkspace() {
  const [data,setData]=useState<WorkspaceData|null>(null);
  const [events,setEvents]=useState<ToolEvent[]>([]);
  const [restaurant,setRestaurant]=useState<Restaurant|null>(null);
  const [dishes,setDishes]=useState<Dish[]>([]);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [order,setOrder]=useState<Order|null>(null);
  const [extra,setExtra]=useState(false);
  const [spicy,setSpicy]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function refresh() {
    const r=await fetch('/api');
    if(!r.ok) throw Error('Workspace unavailable');
    const d=await r.json() as WorkspaceData;setData(d);return d;
  }
  useEffect(()=>{fetch('/api').then(r=>r.json()).then((d:WorkspaceData)=>setData(d)).catch(()=>setError('Workspace unavailable'));},[]);
  async function tool<T>(name:string,args:Record<string,unknown>={}):Promise<T> {
    setEvents(e=>[...e,{name,status:'running'}]);
    try {
      const result=await request<T>('tool',{name,args});
      setEvents(e=>[...e.slice(0,-1),{name,status:'completed'}]);
      return result;
    } catch(e) {
      setEvents(old=>[...old.slice(0,-1),{name,status:'failed'}]);throw e;
    }
  }
  async function run(fn:()=>Promise<void>) {
    setBusy(true);setError('');
    try {await fn();} catch(e){setError(errorMessage(e));} finally{setBusy(false);}
  }
  async function discover() {
    setEvents([]);setPreview(null);setOrder(null);setRestaurant(null);setDishes([]);
    const current=await refresh();
    if(current.cart.items.length) throw Error('Clear the existing cart before starting the guided demo.');
    const p=current.profile;
    const restaurants=await tool<Restaurant[]>('search_restaurants',{city:p.city,diet:p.diet,budget:p.budget,...(spicy?{spice:4}:{})});
    for(const r of restaurants) {
      const menu=await tool<Dish[]>('get_menu',{restaurantId:r.id,compatibleOnly:true});
      const choices=menu.filter(d=>(!spicy || d.spice_level>=4) && d.price+Math.round(d.price*.05)+35<=p.budget)
        .sort((a,b)=>b.rating-a.rating || a.price-b.price).slice(0,4);
      if(choices.length) {setRestaurant(r);setDishes(choices);return;}
    }
    throw Error('No matching dish fits the current preferences and total budget. Try turning off the spicy filter or changing the profile.');
  }
  async function add(d:Dish) {
    await tool('add_to_cart',{dishId:d.id,quantity:1});
    await tool('view_cart');await refresh();setPreview(null);
  }
  async function review() {const p=await tool<Preview>('preview_order');setPreview(p);setExtra(false);}
  async function confirm() {
    if(!preview) return;
    const placed=await tool<Order>('place_order',{confirmationId:preview.confirmationId,confirmed:true,extra});
    setOrder(placed);setPreview(null);await refresh();
  }
  async function track() {
    if(!order) return;
    setOrder(await tool<Order>('track_order',{orderId:order.id}));
  }
  async function clear() {
    await request('clear');setPreview(null);setOrder(null);setRestaurant(null);setDishes([]);await refresh();
  }
  return <main className="demo-layout">
    <header className="demo-header"><Link href="/">← Workspace</Link><span className="eyebrow">GUIDED DEMO</span></header>
    <div className="page-head"><div className="eyebrow">TWIGGY GENIE</div><h1>Ordering walkthrough</h1><p>Explore the real local commerce tools, review a meal and track a simulated order.</p></div>
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="demo-grid"><section className="demo-stage">
      <h2>1. Discover</h2>
      <p className="muted">Using your saved profile{data?': '+data.profile.city+' · '+data.profile.diet+' · ₹'+data.profile.budget:''}.</p>
      <label className="demo-label"><input type="checkbox" checked={spicy} onChange={e=>setSpicy(e.target.checked)}/> Prefer spicy dishes</label>
      <div className="chips"><button className="primary" disabled={busy || !data || Boolean(data.cart.items.length)} onClick={()=>run(discover)}>Find matching meals</button>
      {Boolean(data?.cart.items.length) && <button className="outline" disabled={busy} onClick={()=>run(clear)}>Clear existing cart</button>}</div>
      {restaurant && <><h3>{restaurant.name}</h3><p className="muted">{restaurant.cuisine} · {restaurant.city}</p>
        {dishes.map(d=><article className="dish-row" key={d.id}><div><b>{d.name}</b><div className="muted">₹{d.price} · Spice {d.spice_level}/5 · {d.prep_minutes} min prep</div></div>
        <button className="outline" disabled={busy || Boolean(data?.cart.items.length)} onClick={()=>run(()=>add(d))}>Add to cart</button></article>)}</>}
      {Boolean(data?.cart.items.length) && <><h2>2. Review</h2>{data?.cart.items.map(d=><p key={d.id}>{d.quantity} × {d.name} · ₹{d.price} each</p>)}
        <p>Subtotal ₹{data?.cart.subtotal} · Tax ₹{data?.cart.tax} · Delivery ₹{data?.cart.delivery}</p>
        <p><b>Total ₹{data?.cart.total}</b> · Estimated {data?.cart.eta} min</p>
        {!preview && <button className="primary" disabled={busy} onClick={()=>run(review)}>Review order</button>}
        {preview && <div className="preview"><h3>Confirm order</h3><p>{preview.restaurant?.name} · ₹{preview.total}</p>
          {preview.items.map(d=><small key={d.id}>{d.quantity} × {d.name} · Allergens {d.allergens.join(', ') || 'unknown'}</small>)}
          {preview.additionalConfirmation && <label><input type="checkbox" checked={extra} onChange={e=>setExtra(e.target.checked)}/> Confirm amount above ₹2,000</label>}
          <button className="primary" disabled={busy || (preview.additionalConfirmation&&!extra)} onClick={()=>run(confirm)}>Confirm order</button>
        </div>}
      </>}
      {order && <><h2>3. Track</h2><p>Order #{order.id} · <b>{order.status.replaceAll('_',' ')}</b></p>
        <button className="outline" disabled={busy} onClick={()=>run(track)}>Refresh status</button></>}
    </section><aside className="demo-stage"><div className="eyebrow">LIVE ACTIVITY</div><h2>Tool trace</h2>
      {!events.length && <p className="muted">Tool calls appear here as you use the walkthrough.</p>}
      <ol className="demo-events">{events.map((e,i)=><li key={i}><b>{e.name}</b><span>{e.status}</span></li>)}</ol>
    </aside></div>
  </main>;
}
