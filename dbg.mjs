import { chromium } from '@playwright/test';
const BASE='http://127.0.0.1:4173';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ar-EG'});
const page=await ctx.newPage();
const rows={
  tenants:[{id:'t',name:'روافد',slug:'r',business_type:'real_estate',enabled_modules:['reports','leads','deals','quotations','invoices','collections','automation','custom_fields','email','projects','units','reservations','brokers','visits'],status:'active',phone:null,tax_number:null,address:null,city:null,commercial_register:null,industry:null,logo_path:null,created_at:'2026-11-01T09:00:00+02:00',updated_at:'2026-11-01T09:00:00+02:00'}],
  leads:[{id:'lead-1',tenant_id:'t',created_by:'u',owner_id:null,name:'أحمد سمير',company_name:null,job_title:null,phone:'01012345678',whatsapp:null,email:null,city:'cairo',source:'facebook',status:'contacted',priority:'high',amount_minor:0,currency:'EGP',next_follow_up_at:null,lost_reason:null,notes:null,converted_contact_id:null,created_at:'2026-12-02T09:00:00+02:00',updated_at:'2026-12-02T09:00:00+02:00'}],
};
page.on('response', async r=>{ if(r.url().includes('/rest/v1/') && r.status()>=400) console.log('FAIL', r.status(), r.url().slice(0,140)); });
await page.route('**/rest/v1/**', route=>{
  const u=new URL(route.request().url()); const p=u.pathname;
  if(p.includes('/rpc/')) return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  const t=p.split('/').pop(); const data=rows[t]??[];
  const accept=route.request().headers()['accept']??'';
  const body=accept.includes('pgrst.object')? (data[0]??null) : data;
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
});
await page.route('**/functions/v1/**', r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,configured:false})}));
await page.goto(BASE+'/login',{waitUntil:'networkidle'});
await page.locator('input[type=email]').fill('crmtest1797339774064@example.com');
await page.locator('input[type=password]').fill('TestPass123!');
await page.getByRole('button',{name:'دخول'}).click();
await page.waitForURL('**/overview',{timeout:30000});
await page.goto(BASE+'/leads/lead-1',{waitUntil:'networkidle'});
await page.waitForTimeout(1500);
console.log('TEXT:', (await page.locator('section').first().innerText()).slice(0,300).replace(/\n/g,' | '));
await browser.close();
