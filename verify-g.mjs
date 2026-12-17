import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const PORT=4173, BASE=`http://127.0.0.1:${PORT}`, OUT='/downloads/stage3-shots';
mkdirSync(OUT,{recursive:true});
const server=spawn('npx',['vite','preview','--port',String(PORT),'--strictPort'],{cwd:'/tmp/work/src',stdio:'ignore'});
async function up(){for(let i=0;i<60;i++){try{const r=await fetch(BASE);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw new Error('no server');}
const browser=await chromium.launch(); const errors=[];
try{
  await up();
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ar-EG'});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e).slice(0,160)));
  await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});
  await page.fill('input[type="email"]','crmtest1797339774064@example.com');
  await page.fill('input[type="password"]','TestPass123!');
  await page.click('button[type="submit"]');
  await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:30000});
  await page.waitForTimeout(2000);
  const settle=async()=>{await page.waitForFunction(()=>{const m=document.querySelector('main');return m&&(m.innerText??'').length>60&&!(m.innerText??'').includes('جاري التحميل');},undefined,{timeout:25000}).catch(()=>{});await page.waitForTimeout(1000);};
  for(const [w,h,l] of [[1440,900,'1440'],[390,844,'390']]){
    await page.setViewportSize({width:w,height:h});
    await page.goto(`${BASE}/team`,{waitUntil:'domcontentloaded'}); await settle();
    await page.getByRole('button',{name:'دعوة عضو'}).first().click();
    await page.waitForTimeout(900);
    await page.screenshot({path:`${OUT}/g-invite-sheet-${l}.png`});
    if(l==='1440'){
      const dlg = page.getByRole('dialog');
      await dlg.locator('input').nth(0).fill('هدى سامي');
      await dlg.locator('input[type="email"]').fill('huda.invite.test@example.com');
      await page.getByRole('button',{name:'اعمل لينك الدعوة'}).click();
      await page.waitForTimeout(2500);
      await page.screenshot({path:`${OUT}/g-invite-result-1440.png`});
      await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    } else { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  }
  // the join page, signed out, with a token that is not real yet
  const anon=await browser.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
  const jp=await anon.newPage();
  await jp.goto(`${BASE}/join/00000000-0000-4000-8000-000000000000`,{waitUntil:'domcontentloaded'});
  await jp.waitForTimeout(3000);
  await jp.screenshot({path:`${OUT}/g-join-390.png`});
}finally{await browser.close();server.kill('SIGTERM');}
console.log('errors',JSON.stringify([...new Set(errors)].slice(0,6)));
