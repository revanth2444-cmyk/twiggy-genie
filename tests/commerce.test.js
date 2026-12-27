import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TWIGGY_MEMORY='1';
const s=await import('../lib/store.js');
const {callTool}=await import('../lib/tools.js');
const {respond}=await import('../lib/genie.js');

test('official dataset imports with original identifiers',async()=>{
  const db=await s.db();
  assert.equal(Number((await db.query('SELECT count(*) n FROM restaurants'))[0].n),120);
  assert.equal(Number((await db.query('SELECT count(*) n FROM dishes'))[0].n),3000);
  assert.equal((await s.menu('R001'))[0].id,'D0001');
});
test('dietary classifications and ingredient aliases',()=>{
  const d={veg_type:'veg',jain_friendly:true,allergens:['peanut']};
  assert.equal(s.compatible(d,{diet:'veg',allergens:['peanuts']}),false);
  assert.equal(s.compatible({...d,allergens:[]},{diet:'veg',allergens:['dairy']}),false);
  assert.equal(s.compatible({...d,veg_type:'nonveg'},{diet:'eggetarian',allergens:[]}),false);
  assert.equal(s.compatible({...d,jain_friendly:false},{diet:'jain',allergens:[]}),false);
  assert.equal(s.compatible({...d,veg_type:'egg'},{diet:'eggetarian',allergens:[]}),true);
});
test('search, menu and deterministic ETA',async()=>{
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:1000});
  const rs=await callTool('search_restaurants',{city:'Hyderabad'});
  assert.ok(rs.length && rs.every(r=>r.city==='Hyderabad' && r.is_open));
  assert.ok((await callTool('get_menu',{restaurantId:rs[0].id})).length);
  assert.equal(s.eta(10),20);
});
test('cart totals, preview, confirmation and simulated order lifecycle',async()=>{
  await s.clearCart();
  const [r]=await s.search(),p=await s.profile(),d=(await s.menu(r.id)).find(x=>s.compatible(x,p));
  const c=await callTool('add_to_cart',{dishId:d.id,quantity:2});
  assert.equal(c.subtotal,d.price*2);
  assert.equal(c.total,c.subtotal+c.tax+c.delivery);
  await s.saveProfile({...p,budget:5000});
  const preview=await callTool('preview_order');
  assert.match(preview.confirmationId,/^twc_[A-Za-z0-9_-]{30,}$/);
  await assert.rejects(()=>s.place(preview.confirmationId,false));
  const order=await s.place(preview.confirmationId,true,preview.additionalConfirmation);
  assert.equal((await s.track(order.id)).status,'PLACED');
  await assert.rejects(()=>s.place(preview.confirmationId,true),/unavailable|used|expired/i);
  assert.equal((await s.cancel(order.id)).status,'CANCELLED');
  assert.equal((await s.cart()).items.length,0);
});
test('cart edits require a fresh preview',async()=>{
  const [r]=await s.search(),p=await s.profile(),d=(await s.menu(r.id)).find(x=>s.compatible(x,p));
  await s.setQuantity(d.id,1);
  const preview=await s.preview();
  await s.setQuantity(d.id,2);
  await assert.rejects(()=>s.place(preview.confirmationId,true));
  await s.clearCart();
});
test('local Genie uses shared tools and asks for ambiguous requests',async()=>{
  assert.match((await respond('something nice')).message,/what kind/i);
  const b=await respond('find food under 500');
  assert.ok(b.trace.some(t=>t.name==='search_restaurants'));
  assert.ok(b.choices.length);
});

test('evaluation users receive isolated profiles and carts',async()=>{
  const {withUser}=await import('../lib/auth.js');
  await withUser('eval_test_a',async()=>{
    await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:['peanut'],budget:900});
    await s.clearCart();
  });
  await withUser('eval_test_b',async()=>{
    await s.saveProfile({city:'Mumbai',diet:'nonveg',allergens:[],budget:1200});
    await s.clearCart();
  });
  assert.equal((await withUser('eval_test_a',()=>s.profile())).city,'Hyderabad');
  assert.equal((await withUser('eval_test_b',()=>s.profile())).city,'Mumbai');
  assert.deepEqual(await withUser('eval_test_a',()=>s.cart()).then(c=>c.items),[]);
  assert.deepEqual(await withUser('eval_test_b',()=>s.cart()).then(c=>c.items),[]);
});

test('evaluation bearer tokens are stored hashed and resolve to their owner',async()=>{
  const {createEvaluationToken,authenticateBearer,withUser}=await import('../lib/auth.js');
  const issued=await createEvaluationToken({city:'Hyderabad',diet:'veg',allergens:[],budget:500});
  const request=new Request('http://localhost/mcp',{headers:{authorization:'Bearer '+issued.token}});
  assert.equal(await authenticateBearer(request),issued.userId);
  const profile=await withUser(issued.userId,()=>s.profile());
  assert.equal(profile.city,'Hyderabad');
  assert.equal(await authenticateBearer(new Request('http://localhost/mcp')) ,null);
});


test('add_to_cart enforces the saved total budget',async()=>{
  await s.clearCart();
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:100});
  const restaurants=await s.restaurantIndex();
  const r=[...restaurants.values()].find(x=>x.city==='Hyderabad');
  const all=await s.menu(r.id);
  const tooExpensive=all.find(d=>d.veg_type==='veg' && d.price+Math.round(d.price*.05)+35>100);
  assert.ok(tooExpensive);
  await assert.rejects(()=>s.setQuantity(tooExpensive.id,1),/budget/i);
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:1000});
});

test('server-side tools cannot loosen saved diet or allergen restrictions',async()=>{
  await s.clearCart();
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:['peanut'],budget:1500});
  const matches=await s.search({city:'Hyderabad',diet:'nonveg'});
  for(const r of matches) {
    const items=await s.menu(r.id);
    assert.ok(items.some(d=>s.compatible(d,{diet:'veg',allergens:['peanut']})));
  }
  const restaurants=await s.restaurantIndex();
  let forbidden;
  for(const r of restaurants.values()) {
    if(r.city!=='Hyderabad') continue;
    const items=await s.menu(r.id);
    forbidden=items.find(d=>d.veg_type==='nonveg' || d.allergens?.includes('peanut'));
    if(forbidden) break;
  }
  assert.ok(forbidden);
  await assert.rejects(()=>s.setQuantity(forbidden.id,1),/dietary or allergen/i);
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:1500});
});

test('expired confirmation IDs cannot place orders',async()=>{
  await s.clearCart();
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:1500});
  const [r]=await s.search();
  const saved=await s.profile();
  const d=(await s.menu(r.id)).find(x=>s.compatible(x,saved));
  await s.setQuantity(d.id,1);
  const p=await s.preview();
  const database=await s.db();
  const [row]=await database.query('SELECT id FROM user_previews WHERE confirmation_hash IS NOT NULL ORDER BY id DESC LIMIT 1');
  await database.query('UPDATE user_previews SET created=? WHERE id=?',[Date.now()-300001,row.id]);
  await assert.rejects(()=>s.place(p.confirmationId,true),/expired|unavailable/i);
  await s.clearCart();
});
