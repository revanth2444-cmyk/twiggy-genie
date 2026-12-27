import { callTool } from './tools.js';
import { profile, compatible, etaForRestaurant, activeAddress, restaurantIndex, setQuantity, clearCart, orders, normalize } from './store.js';
import { normalizeFoodRequest } from './language.js';

const numbers={one:1,two:2,three:3,four:4,five:5,ten:10};
const words=s=>s.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
const amount=s=>Number(s) || numbers[s] || 1;
const total=(price,quantity)=>price*quantity+Math.round(price*quantity*.05)+35;
const desserts=/gulab jamun|rasmalai|kheer|halwa|ladoo|jalebi|kulfi|cake|ice cream|dessert/i;
const phrases=['chicken biryani','paneer biryani','egg fried rice','fried rice','masala dosa','dosa','biryani','paneer','chicken','prawn','pizza','pasta','samosa','thali','rice','dosa'];
function dishPhrase(text) {
  return phrases.find(p=>text.includes(p)) || (/dessert|sweet|mithai/.test(text)?'dessert':null);
}
function matches(d,r,phrase) {
  if (!phrase) return true;
  if (phrase==='dessert') return desserts.test(d.name) || /dessert/i.test(r.cuisine);
  const name=d.name.toLowerCase();
  return words(phrase).every(w=>name.includes(w));
}
function constraints(text,previous,saved) {
  const c={...previous,allergens:[...(previous?.allergens || [])]};
  const budget=text.match(/(?:under|below|budget|within|up to)\s*(?:â‚¹|rs\.?\s*)?(\d+)/);
  const time=text.match(/(\d+)\s*(?:minutes|mins|minute|min)\b/);
  if(budget) c.budget=Math.min(Number(budget[1]),saved.budget);
  if(time) c.maxEta=Number(time[1]);
  if(/less spicy|mild|not spicy|low spice/.test(text)) c.maxSpice=2;
  else if(/spicy|teekha|hot food/.test(text)) c.minSpice=4;
  if(/less spicy|mild|not spicy|low spice/.test(text)) delete c.minSpice;
  else if(/spicy|teekha|hot food/.test(text)) delete c.maxSpice;
  const aliases={peanut:/peanut|groundnut/,dairy:/dairy|milk|lactose/,gluten:/gluten|wheat/,soy:/soy|soya/,egg:/\beggs?\b/,tree_nut:/tree.?nuts?|\bcashew|\balmond/,shellfish:/shellfish|prawn|shrimp/};
  if(/\bno\b|without|allerg|\bfree\b|avoid|cannot eat|can't eat/.test(text)) {
    for(const [name,re] of Object.entries(aliases)) if(re.test(text)) c.allergens.push(name);
  }
  c.allergens=[...new Set([...saved.allergens,...c.allergens].map(normalize))];
  if(/\bjain\b/.test(text)) c.diet='jain';
  else if(/\bvegetarian\b|\bveg\b/.test(text) && saved.diet!=='jain') c.diet='veg';
  return c;
}
export async function respond(text,state={}) {
  const trace=[];
  const call=async(name,args={})=>{
    try {const result=await callTool(name,args);trace.push({name,status:'completed'});return result;}
    catch(e){trace.push({name,status:'failed'});throw e;}
  };
  const reply=(message,more={})=>({message,trace,state,...more});
  const t=normalizeFoodRequest(text), saved=await profile();
  try {
    if(/^(start over|reset conversation)[.! ]*$/.test(t)) {
      state={};return reply('Conversation preferences reset. Your cart is unchanged.');
    }
    const c=constraints(t,state.constraints,saved);
    const address=await activeAddress(),locations=await restaurantIndex();
    const prefs={...saved,...c,allergens:c.allergens};
    state={...state,constraints:c};
    const isYes=/^(yes|confirm|place order|yes confirm)[.! ]*$/.test(t);
    const isExtraApproval=/^(confirm additional amount|approve additional amount|yes confirm additional amount)[.! ]*$/.test(t);
    const isNo=/^(no|no thanks|cancel|do not place|don't place)[.! ]*$/.test(t);
    if(!isYes && !isExtraApproval) state={...state,pendingCancelId:undefined};
    const eligible=(d)=>compatible(d,prefs) && (!c.maxEta || etaForRestaurant(d.prep_minutes,locations.get(d.restaurant_id),address)<=c.maxEta) && (!c.minSpice || d.spice_level>=c.minSpice) && (c.maxSpice===undefined || d.spice_level<=c.maxSpice);
    const budget=c.budget || saved.budget;
    const validateCart=(cart)=>{
      if(cart.items.some(d=>!eligible(d))) throw Error('The cart does not match the current conversation preferences. Please update it.');
      if(cart.total>budget) throw Error('The cart exceeds your current budget.');
    };
    async function offerAlternatives(message) {
      const restaurants=await call('search_restaurants',{city:saved.city,diet:prefs.diet,budget,allergens:prefs.allergens,...(c.minSpice?{spice:c.minSpice}:{}),...(c.maxSpice!=null?{maxSpice:c.maxSpice}:{}),...(c.maxEta?{maxEta:c.maxEta}:{})});
      const options=[];
      for(const r of restaurants.slice(0,6)) {
        if(cart.restaurant && cart.restaurant.id!==r.id) continue;
        for(const d of await call('get_menu',{restaurantId:r.id})) {
          if(eligible(d) && total(d.price,1)<=budget) options.push({...d,restaurant:r});
        }
      }
      options.sort((a,b)=>b.rating-a.rating || a.price-b.price);
      const alternatives=[], seen=new Set();
      for(const d of options) {
        const key=d.name.toLowerCase().replace(/\s*\(.*\)$/,'');
        if(seen.has(key)) continue;
        seen.add(key);alternatives.push(d);
        if(alternatives.length===4) break;
      }
      state={...state,choices:alternatives,choiceIds:alternatives.map(d=>d.id),confirmationId:undefined};
      return reply(message+(alternatives.length?' Here are some alternatives. Choose one if you want to add it.':' No alternatives currently match.'),{alternatives});
    }
    if(isYes && state.pendingCancelId && !/^place order/.test(t)) {
      const order=await call('cancel_order',{orderId:state.pendingCancelId});
      state={constraints:c};return reply('Your order was cancelled.',{order});
    }
    if(state.awaitingExtraConfirmation && isNo) {
      state={...state,confirmationId:undefined,requiresExtraConfirmation:false,awaitingExtraConfirmation:false};
      return reply('Additional amount was not approved. No order was placed, and your cart is unchanged. Review it again if you want to continue.');
    }
    if(isExtraApproval) {
      if(!state.awaitingExtraConfirmation || !state.confirmationId) {
        return reply('There is no pending additional-amount approval. Please review your cart first.');
      }
      validateCart(await call('view_cart'));
      const order=await call('place_order',{confirmationId:state.confirmationId,confirmed:true,extra:true});
      state={constraints:c};
      return reply('You approved the additional amount. Your order has been placed.',{order});
    }
    if(state.pendingAffordableDishId && isNo) {
      state={...state,pendingAffordableDishId:undefined,pendingAffordableQuantity:undefined};
      return reply('No changes made. Your cart is unchanged.');
    }
    if(isYes && state.pendingAffordableDishId && state.pendingAffordableQuantity) {
      const quantity=Number(state.pendingAffordableQuantity);
      if(!Number.isInteger(quantity) || quantity<1 || quantity>20) {
        state={...state,pendingAffordableDishId:undefined,pendingAffordableQuantity:undefined};
        return reply('The suggested quantity is no longer valid. Please request the order again.');
      }
      const currentCart=await call('view_cart');
      validateCart(currentCart);
      await call('add_to_cart',{dishId:state.pendingAffordableDishId,quantity});
      state={...state,pendingAffordableDishId:undefined,pendingAffordableQuantity:undefined,confirmationId:undefined,requiresExtraConfirmation:false,awaitingExtraConfirmation:false};
      const preview=await call('preview_order');
      state={...state,confirmationId:preview.confirmationId,requiresExtraConfirmation:preview.additionalConfirmation===true};
      return reply('Added the agreed quantity to your cart. Review the updated preview and confirm when ready.',{preview});
    }
    if(isYes) {
      if(!state.confirmationId) return reply('Please preview your cart before confirming.');
      validateCart(await call('view_cart'));
      if(state.requiresExtraConfirmation===true) {
        state={...state,awaitingExtraConfirmation:true};
        return reply('This order is above 2,000. Your first confirmation is recorded, but the order has NOT been placed. To approve the additional amount, reply exactly: confirm additional amount. Reply no or cancel to stop.',{awaitingExtraConfirmation:true});
      }
      const order=await call('place_order',{confirmationId:state.confirmationId,confirmed:true,extra:false});
      state={constraints:c};return reply('Your order has been placed.',{order});
    }
    if(/^(preview|checkout|check out|show cart|review order)/.test(t)) {
      const cart=await call('view_cart');
      if(!cart.items.length) return reply('Your cart is empty.');
      validateCart(cart);
      const p=await call('preview_order');
      state={...state,confirmationId:p.confirmationId,requiresExtraConfirmation:p.additionalConfirmation===true,awaitingExtraConfirmation:false};
      return reply(p.additionalConfirmation?'Review the preview. This order needs a separate additional-amount approval after your first confirmation.':'Review the full preview and confirm when ready.',{preview:p});
    }
    if(/^(make it|quantity|change to|set quantity to)\s*(\d+|one|two|three|four|five|ten)/.test(t)) {
      const cart=await call('view_cart'), match=t.match(/(\d+|\bone\b|\btwo\b|\bthree\b|\bfour\b|\bfive\b|\bten\b)/);
      if(cart.items.length!==1) return reply('Which dish should I change?');
      const quantity=amount(match[1]), item=cart.items[0];
      if(quantity<1 || quantity>20) return reply('Choose a quantity between 1 and 20.');
      if(total(item.price,quantity)>budget) return reply('That quantity exceeds your budget. Would you like a smaller quantity?');
      await setQuantity(item.id,quantity);state={...state,confirmationId:undefined};
      return reply('Cart quantity updated.');
    }
    if(/^(clear cart|empty cart)/.test(t)) {
      await clearCart();state={constraints:c};return reply('Your cart is empty now.');
    }
    if(/^(track|status|where is|where's|cancel)\b/.test(t)) {
      const match=t.match(/(?:order\s*#?\s*|#)(\d+)/) || t.match(/^(?:track|cancel|status)\s+(\d+)/);
      if(!match) return reply('What is the order number?');
      const order=await call('track_order',{orderId:Number(match[1])});
      if(t.startsWith('cancel')) {
        if(!['PLACED','ACCEPTED'].includes(order.status)) return reply('This order can no longer be cancelled.',{order});
        state={...state,pendingCancelId:order.id,confirmationId:undefined};
        return reply('Cancel order #'+order.id+'? Please say yes to confirm.',{order});
      }
      return reply('Order #'+order.id+' is '+order.status.replaceAll('_',' ').toLowerCase()+'.',{order});
    }
    if(/\bmenu\b/.test(t)) {
      const id=t.match(/\br\d{3}\b/)?.[0]?.toUpperCase();
      const name=t.match(/menu (?:of|for|at|from) (.+?)[.!?]*$/)?.[1]?.trim();
      let restaurantId=id;
      if(!restaurantId && name) {
        const matches=await call('search_restaurants',{city:saved.city,query:name,budget:saved.budget});
        const exact=matches.filter(r=>r.name.toLowerCase().includes(name));
        if(exact.length===1) restaurantId=exact[0].id;
        else if(exact.length>1) return reply('Which restaurant did you mean? '+exact.map(r=>r.name+' ('+r.id+')').join(', '));
        else return reply('No matching restaurant was found in your city.');
      }
      if(!restaurantId) return reply('Which restaurant menu would you like? Give its name or ID.');
      const dishes=(await call('get_menu',{restaurantId,compatibleOnly:true})).filter(eligible);
      state={...state,confirmationId:undefined};
      return reply(dishes.length?'Here are the menu items matching your saved dietary preferences.':'No menu items match your saved dietary preferences.',{menu:dishes,menuRestaurantId:restaurantId});
    }
    const cart=await call('view_cart');
    if(/\b(swap|replace|substitute)\b/.test(t)) {
      if(!cart.items.length) return reply('Which dish would you like to replace? Your cart is empty.');
      const target=cart.items.find(d=>words(d.name).some(w=>w.length>3 && t.includes(w))) || (cart.items.length===1?cart.items[0]:null);
      if(!target) return reply('Which cart dish should I replace?');
      const menu=await call('get_menu',{restaurantId:target.restaurant_id});
      const replacement=menu.filter(d=>d.id!==target.id && eligible(d) && (!/less spicy|mild|less spice/.test(t) || d.spice_level<target.spice_level) && total(d.price,target.quantity)<=budget)
        .sort((a,b)=>b.rating-a.rating || a.price-b.price)[0];
      if(!replacement) return reply('I could not find a matching replacement at this restaurant.');
      await setQuantity(target.id,0);
      try {await call('add_to_cart',{dishId:replacement.id,quantity:target.quantity});}
      catch(e){await setQuantity(target.id,target.quantity);throw e;}
      state={...state,confirmationId:undefined};
      return reply('Replaced '+target.name+' with '+replacement.name+'. Review your updated cart.');
    }
    const ordinal=t.match(/^(?:add|choose|select|pick)(?: the)?\s*(first|second|third|fourth|[1-4])(?: one| dish| option)?[.! ]*$/);
    if(ordinal) {
      const index=({first:0,second:1,third:2,fourth:3})[ordinal[1]] ?? Number(ordinal[1])-1;
      const id=state.choiceIds?.[index];
      if(!id) return reply('Please choose from the latest recommendations.');
      const choice=state.choices?.find(d=>d.id===id);
      if(!choice || !eligible(choice) || total(choice.price,1)>budget) return reply('That option no longer matches your preferences.');
      await call('add_to_cart',{dishId:id,quantity:1});state={...state,confirmationId:undefined};
      return reply('Added '+choice.name+' to your cart.');
    }
    if(/^(something nice|surprise me|food|something|help)[.! ]*$/.test(t) || t.length<3) {
      return reply('What kind of food would you like, and what is your budget?');
    }
    const allergies=prefs.allergens;
    if((/\beggs?\b/.test(t) && allergies.includes('egg')) ||
       (/\b(prawn|prawns|shrimp)\b/.test(t) && allergies.includes('shellfish'))) {
      return await offerAlternatives('That dish conflicts with your saved allergy, so I cannot add it.');
    }
    const named=t.match(/from (.+?)(?:,|$)/)?.[1]?.replace(/\s+(?:please|whatever.*|for \w+).*$/,'').trim();
    const phrase=dishPhrase(t);
    if(/usual|favorite|favourite/.test(t)) {
      const past=(await orders()).filter(o=>o.status!=='CANCELLED' && (!named || o.restaurant.name.toLowerCase()===named));
      const favorites=new Map();
      for(const o of past) for(const d of o.items) {
        if(!eligible(d) || total(d.price,1)>budget || o.restaurant.city!==saved.city) continue;
        const key=d.id, old=favorites.get(key);
        favorites.set(key,{...d,restaurant:o.restaurant,count:(old?.count || 0)+d.quantity});
      }
      const choices=[...favorites.values()].sort((a,b)=>b.count-a.count);
      if(!choices.length) return reply('I could not find a previous order matching those preferences.');
      const best=choices.filter(d=>d.count===choices[0].count).slice(0,4);
      state={...state,choices:best,choiceIds:best.map(d=>d.id),confirmationId:undefined};
      return reply('These are your most frequently ordered matching dishes. Choose one to add.',{choices:best});
    }
    const filters={city:saved.city,diet:prefs.diet,budget,allergens:prefs.allergens,...(c.minSpice?{spice:c.minSpice}:{}),...(c.maxSpice!=null?{maxSpice:c.maxSpice}:{}),...(c.maxEta?{maxEta:c.maxEta}:{})};
    if(named) filters.query=named;
    const cuisine=['south indian','north indian','chinese','italian','street food','seafood','healthy'].find(x=>t.includes(x));
    if(cuisine && !named) filters.cuisine=cuisine;
    if(phrase && !named) filters.dishQuery=phrase;
    const rs=await call('search_restaurants',filters);
    let choices=[];
    for(const r of rs.slice(0,6)) {
      if(named && !r.name.toLowerCase().includes(named)) continue;
      for(const d of await call('get_menu',{restaurantId:r.id})) {
        if(!eligible(d) || !matches(d,r,phrase) || total(d.price,1)>budget) continue;
        if(cart.restaurant && cart.restaurant.id!==r.id) continue;
        choices.push({...d,restaurant:r});
      }
    }
    choices.sort((a,b)=>b.rating-a.rating || a.price-b.price || a.id.localeCompare(b.id));
    choices=choices.slice(0,4);
    state={...state,choices,choiceIds:choices.map(d=>d.id),confirmationId:undefined};
    if(!choices.length) {
      const subject=named || phrase || 'a dish';
      return await offerAlternatives('No matching '+subject+' is available in your city with these preferences and budget.');
    }
    const orderRequest=/^order\b/.test(t) && Boolean(phrase);
    if(orderRequest) {
      const count=amount(t.match(/^order\s+(\d+|one|two|three|four|five|ten)\b/)?.[1] || t.match(/\bfor (\d+|one|two|three|four|five|ten)\b/)?.[1] || 'one');
      if(count>20) return reply('Please choose a quantity of 20 or less.');
      const existingSubtotal=cart.subtotal || 0;
      const estimatedSubtotal=existingSubtotal+choices[0].price*count;
      const estimated=estimatedSubtotal+Math.round(estimatedSubtotal*.05)+(estimatedSubtotal>0?35:0);
      if(estimated>budget) {
        let affordable=0;
        for(let q=1;q<=count;q++) {
          const candidateSubtotal=existingSubtotal+choices[0].price*q;
          const candidateTotal=candidateSubtotal+Math.round(candidateSubtotal*.05)+(candidateSubtotal>0?35:0);
          if(candidateTotal<=budget) affordable=q;
          else break;
        }
        if(affordable>0) {
          state={...state,pendingAffordableDishId:choices[0].id,pendingAffordableQuantity:affordable,confirmationId:undefined};
          return reply('The requested quantity of '+count+' exceeds your budget. You can afford '+affordable+' × '+choices[0].name+' within your budget. Would you like me to add '+affordable+'?');
        }
        return reply('Even one '+choices[0].name+' would exceed your remaining budget. Please choose a less expensive dish or increase your budget.');
      }
      await call('add_to_cart',{dishId:choices[0].id,quantity:count});
      const p=await call('preview_order');state={...state,confirmationId:p.confirmationId,requiresExtraConfirmation:p.additionalConfirmation===true,awaitingExtraConfirmation:false};
      return reply('Added '+count+' Ã— '+choices[0].name+'. Review the complete preview before confirming.',{preview:p,choices:[]});
    }
    return reply(allergies.length?'Here are alternatives matching your dietary and listed allergen preferences. Choose a dish or say â€œadd firstâ€.':'Here are matching options. Choose a dish or say â€œadd firstâ€.',{choices});
  } catch(e) {return reply(e instanceof Error?e.message:'Unable to complete the request.');}
}
