import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TWIGGY_MEMORY='1';
const s=await import('../lib/store.js');
test('saved addresses provide distance-based delivery estimates',async()=>{
  await s.saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:1500});
  const [r]=await s.search();
  const home=await s.saveAddress({label:'Home',street:'Example Street',city:'Hyderabad',lat:r.lat,lng:r.lng});
  assert.equal((await s.activeAddress()).id,home.id);
  assert.equal(s.deliveryDistance(r,home),0);
  const p=await s.profile(),dish=(await s.menu(r.id)).find(d=>s.compatible(d,p));
  await s.setQuantity(dish.id,1);
  assert.equal((await s.cart()).eta,dish.prep_minutes);
  assert.equal((await s.cart()).deliveryAddress.id,home.id);
  await s.clearCart();await s.removeAddress(home.id);
  assert.equal(await s.activeAddress(),null);
  assert.equal(s.deliveryDistance(r),3);
});
test('geographic distance and address selection follow city changes',async()=>{
  assert.ok(Math.abs(s.distanceKm(0,0,0,1)-111.19)<0.02);
  const a=await s.saveAddress({label:'Office',street:'Example Avenue',city:'Pune'});
  assert.equal((await s.profile()).city,'Pune');
  await s.saveProfile({...await s.profile(),city:'Delhi'});
  assert.equal(await s.activeAddress(),null);
  await s.selectAddress(a.id);
  assert.equal((await s.profile()).city,'Pune');
  assert.equal((await s.activeAddress()).id,a.id);
  await s.removeAddress(a.id);
});
