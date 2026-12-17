import { chromium } from '@playwright/test';
const BASE='http://127.0.0.1:4174';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.goto(BASE+'/',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await p.screenshot({path:'/downloads/v-landing.png'});
await p.goto(BASE+'/login',{waitUntil:'networkidle'});
await p.fill('input[type=email]','crmtest1797339774064@example.com');
await p.fill('input[type=password]','TestPass123!');
await p.click('button[type=submit]'); await p.waitForTimeout(3500);
const out=[];
for (const path of ['/settings/portals','/reports/developer','/leads','/units']) {
  await p.goto(BASE+path,{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const t=(await p.locator('body').innerText()).replace(/\s+/g,' ').slice(0,120);
  await p.screenshot({path:'/downloads/v-'+path.replace(/\//g,'_')+'.png'});
  out.push([path,t]);
}
await b.close(); console.log(JSON.stringify({out,errs},null,1));
