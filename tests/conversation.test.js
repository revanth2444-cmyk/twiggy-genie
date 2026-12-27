import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TWIGGY_MEMORY='1';
const {saveProfile,clearCart,cart,orders,preferenceMemory}=await import('../lib/store.js');
const {respond}=await import('../lib/genie.js');
test('a named meal can be reviewed, edited and confirmed across turns',async()=>{
  await saveProfile({city:'Hyderabad',diet:'nonveg',allergens:[],budget:1500});
  await clearCart();
  const first=await respond('order chicken biryani for two');
  assert.ok(first.preview,first.message);
  assert.equal((await cart()).items[0].quantity,2);
  const edit=await respond('make it one',first.state);
  assert.equal((await cart()).items[0].quantity,1);
  assert.ok(!edit.state.confirmationId);
  const review=await respond('preview order',edit.state);
  assert.ok(review.preview,review.message);
  const placed=await respond('yes',review.state);
  assert.ok(placed.order,placed.message);
  assert.equal((await cart()).items.length,0);
  assert.ok((await orders()).length);
  const memory=await preferenceMemory();
  assert.equal(memory.orderCount,1);
  assert.ok(memory.dishes.length);
  assert.equal(memory.dishes[0].dish.id,placed.order.items[0].id);
  assert.ok((await respond('order my usual')).choices?.length);
});
test('conversation keeps the budget and spice preference across turns',async()=>{
  await saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:1000});
  await clearCart();
  const first=await respond('find spicy food under 400');
  const second=await respond('show me paneer',first.state);
  assert.equal(second.state.constraints.budget,400);
  assert.equal(second.state.constraints.minSpice,4);
  for(const d of second.choices || []) {
    assert.ok(d.spice_level>=4);
    assert.ok(d.price+Math.round(d.price*.05)+35<=400);
  }
});
test('Genie can show a menu and track and cancel a simulated order',async()=>{
  await clearCart();
  await saveProfile({city:'Hyderabad',diet:'nonveg',allergens:[],budget:1500});
  const menu=await respond('show menu for R004');
  assert.equal(menu.menuRestaurantId,'R004');
  assert.ok(menu.menu.length);
  const meal=await respond('order chicken biryani');
  assert.ok(meal.preview,meal.message);
  const placed=await respond('yes',meal.state);
  const id=placed.order.id;
  const tracked=await respond('track order #'+id);
  assert.equal(tracked.order.id,id);
  const cancel=await respond('cancel order #'+id);
  assert.match(cancel.message,/confirm/i);
  const result=await respond('yes',cancel.state);
  assert.equal(result.order.status,'CANCELLED');
});


test('orders above 2,000 require separate explicit additional-amount approval',async()=>{
  await saveProfile({city:'Hyderabad',diet:'veg',allergens:[],budget:5000});
  await clearCart();

  const first=await respond('order 10 paneer biryanis for the office');
  assert.ok(first.preview,first.message);
  assert.equal(first.preview.additionalConfirmation,true);

  const acknowledged=await respond('yes',first.state);
  assert.equal(acknowledged.order,undefined);
  assert.equal(acknowledged.state.awaitingExtraConfirmation,true);
  assert.match(acknowledged.message,/NOT been placed/i);
  assert.equal((await cart()).items.length,1);

  const placed=await respond('confirm additional amount',acknowledged.state);
  assert.ok(placed.order,placed.message);
  assert.equal((await cart()).items.length,0);

  const second=await respond('order 10 paneer biryanis for the office');
  assert.ok(second.preview,second.message);

  const secondAcknowledged=await respond('yes',second.state);
  const refused=await respond('no',secondAcknowledged.state);
  assert.equal(refused.order,undefined);
  assert.equal(refused.state.confirmationId,undefined);
  assert.equal((await cart()).items.length,1);
});
