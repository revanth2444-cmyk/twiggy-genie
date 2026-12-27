import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { database, migrate } from './database.js';
import { currentUserId } from './auth.js';
import { createHash, randomBytes } from 'node:crypto';

let initialized;
export async function db() {
  if(!initialized) initialized=(async()=>{
    const handle=await database();
    if(handle.kind==='sqlite') {
      await migrate(handle);
      const [row]=await handle.query('SELECT count(*) AS n FROM restaurants');
      if(!Number(row.n)) await importData(handle);
    }
    return handle;
  })().catch(e=>{initialized=undefined;throw e;});
  return initialized;
}
export async function migrateDatabase() {const handle=await database();await migrate(handle);return handle;}
export async function importData(handle) {
  const dbase=handle || await db();
  const read=name=>JSON.parse(readFileSync(join(process.cwd(),'data','original',name+'.json'),'utf8'));
  const restaurants=read('restaurants'),dishes=read('dishes');
  await dbase.transaction(async tx=>{
    async function batch(table,columns,rows,update) {
      for(let i=0;i<rows.length;i+=100) {
        const chunk=rows.slice(i,i+100), placeholders=chunk.map(()=> '('+columns.map(()=>'?').join(',')+')').join(',');
        await tx.query('INSERT INTO '+table+' ('+columns.join(',')+') VALUES '+placeholders+' ON CONFLICT(id) DO UPDATE SET '+update,chunk.flat());
      }
    }
    await batch('restaurants',['id','data'],restaurants.map(r=>[r.id,JSON.stringify(r)]),'data=excluded.data');
    await batch('dishes',['id','restaurant_id','data'],dishes.map(d=>[d.id,d.restaurant_id,JSON.stringify(d)]),'restaurant_id=excluded.restaurant_id,data=excluded.data');
  });
  return {restaurants:restaurants.length,dishes:dishes.length};
}
export async function profile(handle) {
  const d=handle || await db(), userId=currentUserId(), [row]=await d.query('SELECT data FROM user_profiles WHERE user_id=?',[userId]);
  if(row) return JSON.parse(row.data);
  const [user]=await d.query('SELECT profile FROM twiggy_users WHERE id=?',[userId]);
  const fallback=user?.profile ? JSON.parse(user.profile) : {city:'Hyderabad',diet:'veg',allergens:[],budget:500};
  return fallback;
}
export async function saveProfile(p,handle) {
  if(!['veg','nonveg','jain','eggetarian'].includes(p.diet) || typeof p.city!=='string' || !Array.isArray(p.allergens) || !p.allergens.every(a=>typeof a==='string') || !Number.isFinite(p.budget) || p.budget<1) throw Error('Invalid profile');
  const value={city:p.city,diet:p.diet,allergens:p.allergens.map(normalize).filter(Boolean),budget:p.budget};
  const d=handle || await db();
  await d.query('INSERT INTO user_profiles(user_id,data) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data',[currentUserId(),JSON.stringify(value)]);
  return value;
}
export function normalize(s) {
  const v=String(s).trim().toLowerCase().replace(/[ -]+/g,'_');
  return ({peanuts:'peanut',groundnut:'peanut',groundnuts:'peanut',nuts:'tree_nut',nut:'tree_nut',tree_nuts:'tree_nut',milk:'dairy',eggs:'egg',soya:'soy'})[v] || v;
}
export function compatible(dish,p) {
  const diet=p.diet==='jain'?dish.jain_friendly===true && dish.veg_type==='veg':p.diet==='veg'?dish.veg_type==='veg':p.diet==='eggetarian'?['veg','egg'].includes(dish.veg_type):['veg','egg','nonveg'].includes(dish.veg_type);
  const excluded=(p.allergens || []).map(normalize), known=Array.isArray(dish.allergens) && dish.allergens.length>0;
  return diet && (!excluded.length || (known && !dish.allergens.map(normalize).some(a=>excluded.includes(a))));
}
export async function addresses(handle) {
  const d=handle || await db();
  return (await d.query('SELECT id,data FROM user_addresses WHERE user_id=? ORDER BY id',[currentUserId()])).map(r=>({id:Number(r.id),...JSON.parse(r.data)}));
}
export async function activeAddress(handle) {
  const d=handle || await db(), [row]=await d.query('SELECT a.id,a.data FROM user_addresses a JOIN user_address_selection s ON s.address_id=a.id AND s.user_id=a.user_id WHERE s.user_id=?',[currentUserId()]);
  if(!row) return null;
  const a={id:Number(row.id),...JSON.parse(row.data)};
  return a.city.toLowerCase()===(await profile(d)).city.toLowerCase()?a:null;
}
export async function selectAddress(id) {
  const d=await db(), a=(await addresses(d)).find(x=>x.id===Number(id));
  if(!a) throw Error('Address not found');
  await d.query('INSERT INTO user_address_selection(user_id,address_id) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET address_id=excluded.address_id',[currentUserId(),a.id]);
  await saveProfile({...await profile(d),city:a.city},d);
  return a;
}
export async function saveAddress(input) {
  const label=String(input.label || '').trim(),street=String(input.street || '').trim(),city=String(input.city || '').trim();
  if(!label || !street || !['Hyderabad','Bengaluru','Mumbai','Delhi','Chennai','Pune'].includes(city)) throw Error('Enter an address label, street and supported city.');
  const lat=input.lat==null || input.lat===''?null:Number(input.lat),lng=input.lng==null || input.lng===''?null:Number(input.lng);
  if((lat===null)!==(lng===null) || (lat!==null && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180))) throw Error('Enter both coordinates within their valid ranges, or leave both blank.');
  const value=JSON.stringify({label,street,city,lat,lng}),d=await db();
  let id=Number(input.id);
  if(id) {
    if(!(await addresses(d)).some(a=>a.id===id)) throw Error('Address not found');
    await d.query('UPDATE user_addresses SET data=? WHERE id=? AND user_id=?',[value,id,currentUserId()]);
  } else {
    const [row]=await d.query('INSERT INTO user_addresses(user_id,data) VALUES (?,?) RETURNING id',[currentUserId(),value]);id=Number(row.id);
  }
  return selectAddress(id);
}
export async function removeAddress(id) {
  const d=await db();
  await d.query('DELETE FROM user_addresses WHERE id=? AND user_id=?',[Number(id),currentUserId()]);
  await d.query('DELETE FROM user_address_selection WHERE address_id=? AND user_id=?',[Number(id),currentUserId()]);
  return addresses(d);
}
export async function restaurant(id,handle) {
  const d=handle || await db(),[row]=await d.query('SELECT data FROM restaurants WHERE id=?',[id]);
  if(!row) throw Error('Restaurant not found');
  return JSON.parse(row.data);
}
export async function restaurantIndex(handle) {
  const d=handle || await db();
  return new Map((await d.query('SELECT data FROM restaurants')).map(r=>{const v=JSON.parse(r.data);return [v.id,v];}));
}
export async function dish(id,handle) {
  const d=handle || await db(),[row]=await d.query('SELECT data FROM dishes WHERE id=?',[id]);
  if(!row) throw Error('Dish not found');
  return JSON.parse(row.data);
}
export async function menu(id,handle) {
  const d=handle || await db();await restaurant(id,d);
  return (await d.query('SELECT data FROM dishes WHERE restaurant_id=? ORDER BY id',[id])).map(x=>JSON.parse(x.data));
}
export function eta(prep,distance=3) {return prep+Math.ceil(distance/18*60);}
export function distanceKm(lat1,lng1,lat2,lng2) {
  const rad=n=>n*Math.PI/180;
  const a=Math.sin(rad(lat2-lat1)/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(rad(lng2-lng1)/2)**2;
  return Math.round(6371*2*Math.asin(Math.sqrt(Math.min(1,a)))*100)/100;
}
export function deliveryDistance(r,address=null) {
  return address && address.city.toLowerCase()===r.city.toLowerCase() && address.lat!==null && address.lng!==null
    ? distanceKm(r.lat,r.lng,address.lat,address.lng):3;
}
export function etaForRestaurant(prep,r,address=null) {return eta(prep,deliveryDistance(r,address));}
export async function search(filters={}) {
  const d=await db(),saved=await profile(d),p={...saved,...filters,allergens:[...saved.allergens,...(filters.allergens || [])]},address=await activeAddress(d);
  p.budget=Math.min(saved.budget,p.budget || saved.budget);
  const rs=(await d.query('SELECT data FROM restaurants ORDER BY id')).map(x=>JSON.parse(x.data)).filter(r=>
    r.is_open && (!p.city || r.city.toLowerCase()===p.city.toLowerCase()) &&
    (!p.cuisine || r.cuisine.toLowerCase().includes(p.cuisine.toLowerCase())) && (!p.rating || r.rating>=Number(p.rating)));
  if(!rs.length) return [];
  const grouped=new Map();
  const placeholders=rs.map(()=>'?').join(',');
  for(const row of await d.query('SELECT restaurant_id,data FROM dishes WHERE restaurant_id IN ('+placeholders+') ORDER BY id',rs.map(r=>r.id))) {
    const list=grouped.get(row.restaurant_id) || [];list.push(JSON.parse(row.data));grouped.set(row.restaurant_id,list);
  }
  return rs.flatMap(r=>{
    if(!r.is_open || (p.city && r.city.toLowerCase()!==p.city.toLowerCase())) return [];
    if(p.cuisine && !r.cuisine.toLowerCase().includes(p.cuisine.toLowerCase())) return [];
    if(p.rating && r.rating<Number(p.rating)) return [];
    const distance=deliveryDistance(r,address);
    const ds=(grouped.get(r.id) || []).filter(x=>{
      const name=x.name.toLowerCase(),phrase=p.dishQuery?.toLowerCase();
      const matches=!phrase || (phrase==='dessert' ? /gulab jamun|rasmalai|kheer|halwa|ladoo|jalebi|kulfi|cake|ice cream|dessert/i.test(name) || /dessert/i.test(r.cuisine) : phrase.split(' ').every(w=>name.includes(w)));
      return matches && compatible(x,saved) && compatible(x,p) && (!p.budget || x.price+Math.round(x.price*.05)+35<=p.budget) &&
        (!p.spice || x.spice_level>=Number(p.spice)) && (p.maxSpice==null || x.spice_level<=p.maxSpice) &&
        (!p.maxEta || eta(x.prep_minutes,distance)<=Number(p.maxEta));
    });
    if(!ds.length || (p.query && ![r.name,r.cuisine,...ds.map(x=>x.name)].join(' ').toLowerCase().includes(p.query.toLowerCase()))) return [];
    return [{...r,distance_km:distance,estimated_eta:Math.min(...ds.map(x=>eta(x.prep_minutes,distance)))}];
  });
}
export async function cart(handle) {
  const d=handle || await db(),rows=await d.query('SELECT d.data,c.quantity FROM user_cart c JOIN dishes d ON d.id=c.dish_id WHERE c.user_id=? ORDER BY c.dish_id',[currentUserId()]);
  const items=rows.map(x=>({...JSON.parse(x.data),quantity:x.quantity}));
  const subtotal=items.reduce((s,x)=>s+x.price*x.quantity,0),delivery=items.length?35:0,tax=Math.round(subtotal*.05);
  const r=items.length?await restaurant(items[0].restaurant_id,d):null,address=await activeAddress(d);
  const distance=r?deliveryDistance(r,address):0;
  return {items,restaurant:r,subtotal,delivery,tax,total:subtotal+delivery+tax,eta:r?eta(Math.max(...items.map(x=>x.prep_minutes)),distance):0,deliveryAddress:address,distanceKm:distance};
}
export async function setQuantity(id,quantity,add=false) {
  if(!Number.isInteger(quantity) || quantity<0 || quantity>20) throw Error('Quantity must be between 0 and 20');
  const d=await db(),item=await dish(id,d),[old]=await d.query('SELECT quantity FROM user_cart WHERE user_id=? AND dish_id=?',[currentUserId(),id]);
  const next=add?(old?.quantity || 0)+quantity:quantity;
  if(next>20) throw Error('Maximum quantity is 20');
  if(next>0) {
    const r=await restaurant(item.restaurant_id,d),p=await profile(d),current=await cart(d);
    if(!r.is_open) throw Error('Restaurant is closed');
    if(r.city.toLowerCase()!==p.city.toLowerCase()) throw Error('Choose a restaurant in your delivery city');
    if(!compatible(item,p)) throw Error('Dish does not match dietary or allergen preferences');
    if(current.restaurant && current.restaurant.id!==r.id) throw Error('Clear your cart before switching restaurants');
    const subtotal=current.items.filter(x=>x.id!==id).reduce((sum,x)=>sum+x.price*x.quantity,0)+item.price*next;
    const estimatedTotal=subtotal+Math.round(subtotal*.05)+35;
    if(estimatedTotal>p.budget) throw Error('This quantity would exceed your saved budget.');
    await d.query('INSERT INTO user_cart(user_id,dish_id,quantity) VALUES (?,?,?) ON CONFLICT(user_id,dish_id) DO UPDATE SET quantity=excluded.quantity',[currentUserId(),id,next]);
  } else await d.query('DELETE FROM user_cart WHERE user_id=? AND dish_id=?',[currentUserId(),id]);
  return cart(d);
}
export async function clearCart() {const d=await db();await d.query('DELETE FROM user_cart WHERE user_id=?',[currentUserId()]);return cart(d);}
export async function preview() {
  const d=await db(),c=await cart(d),p=await profile(d);
  if(!c.items.length) throw Error('Cart is empty');
  if(c.restaurant.city.toLowerCase()!==p.city.toLowerCase()) throw Error('The restaurant is outside your delivery city');
  if(!c.restaurant.is_open || c.items.some(x=>!compatible(x,p))) throw Error('Cart no longer matches preferences');
  if(c.total>p.budget) throw Error('Cart exceeds your budget');
  const confirmationId='twc_'+randomBytes(32).toString('base64url');
  const confirmationHash=createHash('sha256').update(confirmationId).digest('hex');
  const [row]=await d.query('INSERT INTO user_previews(user_id,summary,created,confirmation_hash) VALUES (?,?,?,?) RETURNING id',[currentUserId(),JSON.stringify(c),Date.now(),confirmationHash]);
  return {confirmationId,...c,additionalConfirmation:c.total>2000};
}
export async function place(confirmationId,confirmed=true,extra=false) {
  if(confirmed===false) throw Error('Explicit confirmation is required');
  if(typeof confirmationId!=='string' || !/^twc_[A-Za-z0-9_-]{30,}$/.test(confirmationId)) throw Error('A valid order confirmation ID is required');
  const confirmationHash=createHash('sha256').update(confirmationId).digest('hex');
  const d=await db();
  return d.transaction(async tx=>{
    const [p]=await tx.query('SELECT * FROM user_previews WHERE confirmation_hash=? AND user_id=?',[confirmationHash,currentUserId()]);
    if(!p || p.used || Date.now()-Number(p.created)>300000) throw Error('Preview is unavailable, already used, or expired');
    const c=await cart(tx),prefs=await profile(tx);
    if(JSON.stringify(c)!==p.summary || !c.items.length || !c.restaurant.is_open || c.restaurant.city.toLowerCase()!==prefs.city.toLowerCase() || c.items.some(x=>!compatible(x,prefs)) || c.total>prefs.budget) throw Error('Cart changed or is no longer eligible. Preview again.');
    if(c.total>2000 && extra!==true) throw Error('Additional confirmation is required above ₹2,000');
    const claimed=await tx.query('UPDATE user_previews SET used=1 WHERE id=? AND user_id=? AND used=0 AND created>? RETURNING id',[p.id,currentUserId(),Date.now()-300000]);
    if(!claimed.length) throw Error('Preview is unavailable, already used, or expired');
    const [row]=await tx.query('INSERT INTO user_orders(user_id,summary,created) VALUES (?,?,?) RETURNING id',[currentUserId(),p.summary,Date.now()]);
    await tx.query('DELETE FROM user_cart WHERE user_id=?',[currentUserId()]);
    return track(Number(row.id),tx);
  });
}
export async function track(id,handle) {
  const d=handle || await db(),[row]=await d.query('SELECT * FROM user_orders WHERE id=? AND user_id=?',[id,currentUserId()]);
  if(!row) throw Error('Order not found');
  return orderFromRow(row);
}
function orderFromRow(row) {
  const minutes=(Date.now()-Number(row.created))/60000;
  const status=row.cancelled?'CANCELLED':minutes<1?'PLACED':minutes<2?'ACCEPTED':minutes<10?'PREPARING':minutes<20?'OUT_FOR_DELIVERY':'DELIVERED';
  return {id:Number(row.id),created:Number(row.created),status,...JSON.parse(row.summary)};
}
export async function orders() {
  const d=await db();return (await d.query('SELECT * FROM user_orders WHERE user_id=? ORDER BY id DESC',[currentUserId()])).map(orderFromRow);
}
export async function preferenceMemory(history) {
  const p=await profile(),counts=new Map(),restaurants=new Map();
  const completed=(history || await orders()).filter(o=>o.status!=='CANCELLED' && o.restaurant?.city===p.city);
  if(!completed.length) return {orderCount:0,preferredSpice:null,restaurants:[],dishes:[]};
  const locations=await restaurantIndex();
  for(const order of completed) {
    const r=locations.get(order.restaurant.id);
    if(!r?.is_open) continue;
    restaurants.set(r.id,{restaurant:r,count:(restaurants.get(r.id)?.count || 0)+1});
    for(const item of order.items) {
      const old=counts.get(item.id);
      counts.set(item.id,{id:item.id,count:(old?.count || 0)+item.quantity});
    }
  }
  const favorites=[];
  let spiceSum=0,spiceCount=0;
  const dbase=await db(),currentItems=new Map(),ids=[...counts.keys()];
  for(let i=0;i<ids.length;i+=100) {
    const batch=ids.slice(i,i+100);
    for(const row of await dbase.query('SELECT data FROM dishes WHERE id IN ('+batch.map(()=>'?').join(',')+')',batch)) {
      const item=JSON.parse(row.data);currentItems.set(item.id,item);
    }
  }
  for(const entry of [...counts.values()].sort((a,b)=>b.count-a.count)) {
    const item=currentItems.get(entry.id);
    if(!item) continue;
    const r=locations.get(item.restaurant_id);
    if(!r?.is_open || !compatible(item,p) || item.price+Math.round(item.price*.05)+35>p.budget) continue;
    spiceSum+=item.spice_level*entry.count;spiceCount+=entry.count;
    if(favorites.length<4) favorites.push({dish:item,restaurant:r,count:entry.count});
  }
  return {orderCount:completed.length,preferredSpice:spiceCount?Math.round(spiceSum/spiceCount*10)/10:null,
    restaurants:[...restaurants.values()].sort((a,b)=>b.count-a.count).slice(0,3),dishes:favorites};
}
export async function cancel(id) {
  const order=await track(id);
  if(!['PLACED','ACCEPTED'].includes(order.status)) throw Error('Order can no longer be cancelled');
  const d=await db();await d.query('UPDATE user_orders SET cancelled=1 WHERE id=? AND user_id=?',[id,currentUserId()]);return track(id,d);
}
