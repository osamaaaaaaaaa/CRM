import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const PORT=4173, BASE=`http://127.0.0.1:${PORT}`, OUT='/downloads/stage2-shots';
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
    await page.goto(`${BASE}/leads`,{waitUntil:'domcontentloaded'}); await settle();
    await page.getByRole('button',{name:'إضافة ليد'}).first().click();
    await page.waitForTimeout(900);
    await page.screenshot({path:`${OUT}/f-lead-sheet-${l}.png`});
    if(l==='1440'){
      await page.getByLabel('الاسم').first().fill('عميل تجربة — شيت الإضافة');
      await page.locator('input[type="tel"]').first().fill('01099887766');
      await page.screenshot({path:`${OUT}/f-lead-sheet-filled-1440.png`});
      await page.getByRole('button',{name:'حفظ'}).first().click();
      await page.waitForTimeout(2500);
      await page.screenshot({path:`${OUT}/f-lead-saved-1440.png`});
    } else {
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    }
    await page.goto(`${BASE}/settings/integrations`,{waitUntil:'domcontentloaded'}); await settle();
    if(l==='1440'){
      await page.getByRole('button',{name:'اطلب التفعيل'}).nth(1).click();
      await page.waitForTimeout(800);
      await page.getByRole('button',{name:'ابعت الطلب'}).click();
      await page.waitForTimeout(2200);
      await page.screenshot({path:`${OUT}/d-request-sent-1440.png`});
    }
  }
}finally{await browser.close();server.kill('SIGTERM');}
console.log('errors',JSON.stringify([...new Set(errors)].slice(0,6)));
