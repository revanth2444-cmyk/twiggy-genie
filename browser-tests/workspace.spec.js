import { test, expect } from '@playwright/test';
test('discover, edit cart, review, confirm and track',async({page,request})=>{
  await request.post('/api',{data:{action:'clear'}});
  await request.post('/api',{data:{action:'profile',profile:{city:'Hyderabad',diet:'veg',allergens:[],budget:5000}}});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Discover restaurants'})).toBeVisible();
  const search=await (await request.post('/api',{data:{action:'search'}})).json();
  let chosen;
  for(const r of search.result) {
    const m=await (await request.post('/api',{data:{action:'menu',id:r.id}})).json();
    const d=m.result.find(x=>x.veg_type==='veg');
    if(d){chosen={r,d};break;}
  }
  expect(chosen).toBeTruthy();
  await page.getByRole('button',{name:new RegExp(chosen.r.name)}).first().click();
  await page.locator('.dish-row').filter({hasText:chosen.d.name}).first().getByRole('button',{name:'+ Add'}).click();
  await expect(page.locator('.cart-item')).toContainText(chosen.d.name);
  await page.locator('.stepper').getByRole('button',{name:'+'}).click();
  await page.getByRole('button',{name:'Review order'}).click();
  await expect(page.getByRole('heading',{name:'Review order'})).toBeVisible();
  await page.getByRole('button',{name:'Confirm order'}).click();
  await expect(page.getByRole('heading',{name:'Order history'})).toBeVisible();
  await expect(page.locator('.order-card').first()).toContainText(chosen.r.name);
});
test('Genie streams a response and mobile navigation remains usable',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.getByRole('button',{name:'Genie',exact:true}).click();
  await page.getByPlaceholder('Ask Genie about a meal…').fill('something nice');
  await page.getByRole('button',{name:'Send'}).click();
  await expect(page.getByText('What kind of food would you like, and what is your budget?')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
test('Genie offers selectable alternatives for an unavailable dish',async({page,request})=>{
  await request.post('/api',{data:{action:'clear'}});
  await request.post('/api',{data:{action:'profile',profile:{city:'Delhi',diet:'nonveg',allergens:[],budget:1000}}});
  await page.goto('/');
  await page.getByRole('button',{name:'Genie',exact:true}).click();
  await page.getByPlaceholder('Ask Genie about a meal…').fill('order chicken biryani for two');
  await page.getByRole('button',{name:'Send'}).click();
  await expect(page.getByText('No matching chicken biryani',{exact:false})).toBeVisible();
  await page.locator('.choice').first().getByRole('button',{name:'+ Add'}).click();
  await expect(page.locator('.cart-item').first()).toBeVisible();
});
test('delivery address book saves and displays a selected address',async({page,request})=>{
  await request.post('/api',{data:{action:'profile',profile:{city:'Hyderabad',diet:'veg',allergens:[],budget:1000}}});
  await page.goto('/');
  await page.getByRole('button',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'+ Add address'}).click();
  await page.getByLabel('Address label').fill('Test home');
  await page.getByLabel('Street address').fill('Example Street');
  await page.getByRole('button',{name:'Save address'}).click();
  await expect(page.getByText('Test home',{exact:true})).toBeVisible();
  await expect(page.getByText('SELECTED',{exact:true})).toBeVisible();
  await page.locator('.address-card').filter({hasText:'Test home'}).getByRole('button',{name:'Remove'}).click();
  await expect(page.locator('.address-card').filter({hasText:'Test home'})).toHaveCount(0);
});
test('guided demo uses the ordering workflow and tracks the result',async({page,request})=>{
  await request.post('/api',{data:{action:'clear'}});
  await request.post('/api',{data:{action:'profile',profile:{city:'Hyderabad',diet:'veg',allergens:[],budget:1000}}});
  await page.goto('/');
  await page.getByRole('link',{name:'Guided demo'}).click();
  await page.getByRole('button',{name:'Find matching meals'}).click();
  await page.getByRole('button',{name:'Add to cart'}).first().click();
  await page.getByRole('button',{name:'Review order'}).click();
  await page.getByRole('button',{name:'Confirm order'}).click();
  await expect(page.getByRole('heading',{name:'3. Track'})).toBeVisible();
  await page.getByRole('button',{name:'Refresh status'}).click();
  await expect(page.getByText('track_order')).toBeVisible();
});
