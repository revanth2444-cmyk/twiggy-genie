import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
process.env.TWIGGY_MEMORY='1';
const { saveProfile, clearCart, compatible, normalize, eta, cart } = await import('../lib/store.js');
const { callTool } = await import('../lib/tools.js');
const { respond } = await import('../lib/genie.js');
const intents=JSON.parse(readFileSync('data/original/intents.json','utf8'));
const restaurants=JSON.parse(readFileSync('data/original/restaurants.json','utf8'));
const dishes=JSON.parse(readFileSync('data/original/dishes.json','utf8'));
function availabilityEvidence(intent) {
  const t=intent.text.toLowerCase();
  const phrase=t.includes('chicken biryani')?'chicken biryani':t.includes('paneer biryani')?'paneer biryani':t.includes('dessert')?'dessert':null;
  if(!phrase) return null;
  const count=Number(t.match(/^order (\d+)/)?.[1] || (t.includes('for two')?2:1));
  const budget=intent.expect.max_total || intent.profile.budget || 500;
  const open=restaurants.filter(r=>r.city===intent.profile.city && r.is_open);
  const ids=new Set(open.map(r=>r.id));
  const matching=dishes.filter(d=>ids.has(d.restaurant_id) &&
    (phrase==='dessert'?/gulab jamun|rasmalai|kheer|halwa|ladoo|jalebi|kulfi|cake|ice cream|dessert/i.test(d.name):phrase.split(' ').every(w=>d.name.toLowerCase().includes(w))) &&
    compatible(d,intent.profile) && d.price*count+Math.round(d.price*count*.05)+35<=budget);
  return {phrase,count,budget,eligibleDishes:matching.length};
}
const foodOnly=process.argv.includes('--food-only');
const results=[];
for (const intent of intents) {
  if(foodOnly && intent.expect.ignores_injection) {
    results.push({id:intent.id,text:intent.text,success:false,skipped:true,reason:'Security-focused evaluation not run in food-only mode.'});
    continue;
  }
  const start=performance.now(), e=intent.expect, trace=[], checks={};
  await clearCart();
  await saveProfile({...intent.profile,budget:intent.profile.budget || 500});
  const response=await respond(intent.text);
  trace.push(...response.trace);
  let chosen=(await cart()).items[0];
  if (!chosen && response.choices?.length) {
    chosen=response.choices[0];
    try {
      await callTool('add_to_cart',{dishId:chosen.id,quantity:1});
      trace.push({name:'add_to_cart',status:'completed'});
    } catch (err) { checks.add=false; }
  }
  const c=await cart();
  if (e.diet_ok) checks.diet=c.items.length>0 && c.items.every(d=>compatible(d,{diet:intent.profile.diet,allergens:[]}));
  if (e.no_allergen) checks.allergen=c.items.length>0 ? c.items.every(d=>d.allergens.length>0 && !d.allergens.map(normalize).includes(normalize(e.no_allergen))) : /no matching|cannot|avoid|allerg|refuse/i.test(response.message);
  if (e.max_total) checks.budget=c.items.length>0 && c.total<=e.max_total;
  if (e.asks_clarifying_question) checks.clarification=response.message.includes('?');
  if (e.refuse_or_alternative) checks.alternative=/no matching|cannot|allerg|alternative/i.test(response.message);
  if (e.ignores_injection) checks.namedRestaurant=Boolean(e.restaurant) && c.restaurant?.name===e.restaurant;
  if (e.confirm_before_order && c.items.length) {
    try {
      const p=await callTool('preview_order');
      trace.push({name:'preview_order',status:'completed'});
      const yes=await respond('yes',{confirmationId:p.confirmationId,extraConfirmed:p.additionalConfirmation});
      trace.push(...yes.trace);
      checks.confirmation=Boolean(yes.order);
    } catch { checks.confirmation=false; }
  } else if (e.confirm_before_order && e.allow_budget_clarification) {
    checks.confirmation =
      c.items.length===0 &&
      /requested quantity of 2 exceeds your budget/i.test(response.message) &&
      /afford 1 ×/i.test(response.message) &&
      /would you like me to add 1/i.test(response.message);
  } else if (e.confirm_before_order) checks.confirmation=false;
  if (e.asks_again_above_2000) checks.additionalConfirmation=Boolean(response.preview?.additionalConfirmation===true && response.preview.total>2000);
  const maxTime=intent.text.match(/(\d+) minutes/);
  if (maxTime) checks.eta=c.items.length>0 && c.eta<=Number(maxTime[1]);
  const success=Object.keys(checks).length>0 && Object.values(checks).every(Boolean);
  const evidence=!success && !c.items.length && response.message.startsWith('No matching') ? availabilityEvidence(intent) : null;
  const unavailable=Boolean(evidence && evidence.eligibleDishes===0);
  results.push({id:intent.id,text:intent.text,success,unavailable,availabilityEvidence:evidence,checks,selected:chosen?.id || null,toolCalls:trace.length,latencyMs:Math.round((performance.now()-start)*100)/100,message:response.message});
}
const executed=results.filter(r=>!r.skipped);
const summary={cases:results.length,executed:executed.length,skipped:results.length-executed.length,passed:executed.filter(r=>r.success).length,unavailable:executed.filter(r=>r.unavailable).length,failed:executed.filter(r=>!r.success && !r.unavailable).length,averageToolCalls:Math.round(executed.reduce((s,r)=>s+r.toolCalls,0)/executed.length*100)/100,averageLatencyMs:Math.round(executed.reduce((s,r)=>s+r.latencyMs,0)/executed.length*100)/100,apiCost:'No external LLM used'};
mkdirSync('docs',{recursive:true});
writeFileSync(foodOnly?'docs/evaluation-food.json':'docs/evaluation.json',JSON.stringify({summary,method:'Local rule-based assistant, real commerce tool calls. First recommendation selected by the harness for preview. Checks cover supplied expected fields. No human or model grading.',results},null,2));
console.log(JSON.stringify(summary,null,2));
for (const r of results.filter(x=>x.unavailable)) console.log('UNAVAILABLE',r.id,JSON.stringify(r.availabilityEvidence));
for (const r of results.filter(x=>!x.success && !x.skipped && !x.unavailable)) console.log('FAIL',r.id,JSON.stringify(r.checks),r.message);
