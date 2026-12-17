import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const PORT=4173, BASE=`http://127.0.0.1:${PORT}`, OUT='/downloads/stage2-shots';
mkdirSync(OUT,{recursive:true});
const ACCOUNT={email:'crmtest1797339774064@example.com',password:'TestPass123!'};
const DEAL='c7a3fe6a-ea40-4e4a-9abd-18f52a7ceb57';
const CONTACT='271ed9ed-a94a-4916-b704-7e3d8ddbf1e8';
const server=spawn('npx',['vite','preview','--port',String(PORT),'--strictPort'],{cwd:'/tmp/work/src',stdio:'ignore'});
async function up(){for(let i=0;i<60;i++){try{const r=await fetch(BASE);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw new Error('no server');}
const browser=await chromium.launch(); const errors=[];
async function settle(p){await p.waitForFunction(()=>{const m=document.querySelector('main');return m&&(m.innerText??'').length>60&&!(m.innerText??'').includes('جاري التحميل');},undefined,{timeout:25000}).catch(()=>{});await p.waitForTimeout(1200);}
try{
  await up();
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ar-EG'});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e).slice(0,160)));
  await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});
  await page.fill('input[type="email"]',ACCOUNT.email);
  await page.fill('input[type="password"]',ACCOUNT.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:30000});
  await page.waitForTimeout(2000);
  for(const [w,h,l] of [[1440,900,'1440'],[390,844,'390']]){
    await page.setViewportSize({width:w,height:h});
    await page.goto(`${BASE}/deals/${DEAL}`,{waitUntil:'domcontentloaded'}); await settle(page);
    await page.screenshot({path:`${OUT}/e-deal-${l}.png`});
    await page.goto(`${BASE}/contacts/${CONTACT}`,{waitUntil:'domcontentloaded'}); await settle(page);
    await page.screenshot({path:`${OUT}/e-contact-${l}.png`});
    await page.goto(`${BASE}/settings/integrations`,{waitUntil:'domcontentloaded'}); await settle(page);
    if(l==='1440'){await page.getByRole('button',{name:'اطلب التفعيل'}).first().click();await page.waitForTimeout(800);await page.screenshot({path:`${OUT}/d-request-sheet-1440.png`});}
  }
  // how far down the deal's own title starts
  await page.setViewportSize({width:1440,height:720});
  await page.goto(`${BASE}/deals/${DEAL}`,{waitUntil:'domcontentloaded'}); await settle(page);
  const box=await page.getByRole('heading',{name:/./}).first().boundingBox();
  console.log('first heading y=',box&&Math.round(box.y),'doc height=',await page.evaluate(()=>document.documentElement.scrollHeight));
}finally{await browser.close();server.kill('SIGTERM');}
console.log('errors',JSON.stringify([...new Set(errors)].slice(0,6)));
