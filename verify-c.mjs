import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const PORT=4173, BASE=`http://127.0.0.1:${PORT}`, OUT='/downloads/stage2-shots';
mkdirSync(OUT,{recursive:true});
const PROPERTY=['projects','units','reservations','brokers','visits'];
const server=spawn('npx',['vite','preview','--port',String(PORT),'--strictPort'],{cwd:'/tmp/work/src',stdio:'ignore'});
async function up(){for(let i=0;i<60;i++){try{const r=await fetch(BASE);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw new Error('no server');}
const browser=await chromium.launch();
try{
  await up();
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ar-EG'});
  await ctx.route(/\/rest\/v1\/tenants/, async route=>{
    const res=await route.fetch(); const body=await res.json();
    const rows=Array.isArray(body)?body:[body];
    const patched=rows.map(r=>({...r,business_type:'trading',enabled_modules:(r.enabled_modules??[]).filter(m=>!PROPERTY.includes(m))}));
    await route.fulfill({response:res,json:Array.isArray(body)?patched:patched[0]});
  });
  const page=await ctx.newPage();
  await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});
  await page.fill('input[type="email"]','crmtest1797339774064@example.com');
  await page.fill('input[type="password"]','TestPass123!');
  await page.click('button[type="submit"]');
  await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:30000});
  await page.waitForTimeout(2000);
  const settle=async()=>{await page.waitForFunction(()=>{const m=document.querySelector('main');return m&&(m.innerText??'').length>60&&!(m.innerText??'').includes('جاري التحميل');},undefined,{timeout:25000}).catch(()=>{});await page.waitForTimeout(1200);};
  for(const [w,h,l] of [[1440,900,'1440'],[390,844,'390']]){
    await page.setViewportSize({width:w,height:h});
    await page.goto(`${BASE}/reports`,{waitUntil:'domcontentloaded'}); await settle();
    await page.screenshot({path:`${OUT}/c-reports-trading-${l}.png`});
    console.log(l,'developer link on reports:',await page.getByRole('link',{name:'تقرير للمطور'}).count());
    await page.goto(`${BASE}/reports/developer`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2500);
    console.log(l,'url after /reports/developer:',new URL(page.url()).pathname);
    await page.screenshot({path:`${OUT}/c-developer-redirect-${l}.png`});
    await page.goto(`${BASE}/settings`,{waitUntil:'domcontentloaded'}); await settle();
    console.log(l,'عقارات section count:',await page.getByText('وحدات العقارات',{exact:false}).count());
    await page.screenshot({path:`${OUT}/c-settings-trading-${l}.png`});
  }
}finally{await browser.close();server.kill('SIGTERM');}
