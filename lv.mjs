import { chromium } from '@playwright/test';
const BASE='https://rawafed-crm.web.app';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.goto(BASE+'/login',{waitUntil:'networkidle'});
await p.fill('input[type=email]','crmtest1797339774064@example.com');
await p.fill('input[type=password]','TestPass123!');
await p.click('button[type=submit]'); await p.waitForTimeout(3500);
const out=[];
for (const path of ['/settings/portals','/reports/developer','/units']) {
  await p.goto(BASE+path,{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const t=(await p.locator('body').innerText()).replace(/\s+/g,' ').slice(0,100);
  const sw=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  await p.screenshot({path:'/downloads/live2-'+path.replace(/\//g,'_')+'.png'});
  out.push([path,sw,t]);
}
await b.close(); console.log(JSON.stringify({out,errs},null,1));
