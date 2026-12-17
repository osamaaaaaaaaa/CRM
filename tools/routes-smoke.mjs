import { chromium } from '@playwright/test';
const BASE='http://127.0.0.1:4173';
const EMAIL=/[\w.+-]+@[\w-]+\.[\w.]+/;
const out={errors:[],routes:{}};
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1440,height:900},locale:'ar-EG'});
const p=await ctx.newPage();
p.on('pageerror',e=>out.errors.push(String(e).slice(0,160)));
await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
await p.fill('input[type=email]','crmtest1797339774064@example.com');
await p.fill('input[type=password]','TestPass123!');
await p.click('button[type=submit]');
await p.waitForURL('**/overview',{timeout:40000});
for (const path of ['/overview','/leads','/leads/new','/deals','/activities','/activity-log','/team','/units','/settings']) {
  await p.goto(BASE+path,{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(900);
  const t=await p.locator('body').innerText();
  out.routes[path]={email:(t.match(EMAIL)??[])[0]??null,first:t.split('\n').filter(Boolean).slice(0,2).join(' | ').slice(0,60),overflow:await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)};
}
await p.goto(BASE+'/team',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1200);
await p.screenshot({path:'/downloads/shots/team-1440.png',fullPage:true});
await p.goto(BASE+'/activity-log',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1200);
await p.screenshot({path:'/downloads/shots/activity-log-1440.png',fullPage:true});
await b.close();
console.log(JSON.stringify(out,null,1));
