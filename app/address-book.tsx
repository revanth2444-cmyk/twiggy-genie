'use client';
import { useState } from 'react';
import { errorMessage, type Address } from '../types/workspace';

type AddressDraft = Omit<Address,'id'|'lat'|'lng'> & {id?:number;lat:number|string;lng:number|string};
interface Props {
  addresses?:Address[]; active:Address|null|undefined; city:string; cities:string[];
  api:(action:string,data?:Record<string,unknown>)=>Promise<unknown>; onChanged:()=>Promise<void>;
}
export default function AddressBook({addresses=[],active,city,cities,api,onChanged}:Props) {
  const blank=():AddressDraft=>({label:'Home',street:'',city,lat:'',lng:''});
  const [form,setForm]=useState<AddressDraft|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function perform(action:string,data:Record<string,unknown>) {
    setError('');setBusy(true);
    try {await api(action,data);await onChanged();setForm(null);}
    catch(e){setError(errorMessage(e));}
    finally{setBusy(false);}
  }
  return <section className="address-book">
    <div className="section-head"><div className="eyebrow">DELIVERY</div><h2>Address book</h2></div>
    <p className="muted">Save a delivery address. Optional coordinates improve the travel estimate.</p>
    {error && <p className="notice" role="alert">{error}</p>}
    {addresses.map(a=><article className="address-card" key={a.id}>
      <div className="choice"><b>{a.label}</b>{active?.id===a.id && <span className="status">SELECTED</span>}</div>
      <p>{a.street} · {a.city}</p>
      <div className="chips">
        {active?.id!==a.id && <button disabled={busy} onClick={()=>perform('address_select',{id:a.id})}>Use address</button>}
        <button onClick={()=>setForm({...a,lat:a.lat??'',lng:a.lng??''})}>Edit</button>
        <button disabled={busy} onClick={()=>perform('address_remove',{id:a.id})}>Remove</button>
      </div>
    </article>)}
    {form ? <form className="profile-form" onSubmit={e=>{e.preventDefault();perform('address_save',{address:form});}}>
      <label>Address label<input required value={form.label} onChange={e=>setForm({...form,label:e.target.value})}/></label>
      <label>Street address<input required value={form.street} onChange={e=>setForm({...form,street:e.target.value})}/></label>
      <label>Delivery city<select value={form.city} onChange={e=>setForm({...form,city:e.target.value})}>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Latitude (optional)<input type="number" min="-90" max="90" step="any" value={form.lat} onChange={e=>setForm({...form,lat:e.target.value})}/></label>
      <label>Longitude (optional)<input type="number" min="-180" max="180" step="any" value={form.lng} onChange={e=>setForm({...form,lng:e.target.value})}/></label>
      <div className="chips"><button className="primary" disabled={busy}>Save address</button><button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
    </form> : <button className="outline" onClick={()=>setForm(blank())}>+ Add address</button>}
  </section>;
}
