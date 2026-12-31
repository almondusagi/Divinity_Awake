/* Regression for the rotated iPhone wrapper, with simulated asymmetric device
   safe insets. Serve over a same-origin local HTTP connection, like GitHub Pages.
   DA_CHROME may point to Chromium instead of the Playwright-bundled binary. */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  const f=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
  if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}
  fs.readFile(f,(err,data)=>{if(err){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}).end(data)});
});
async function run(b,url){
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'});
  try{
    await ctx.route(/^https?:/,r=>r.request().url().startsWith(url)?r.continue():r.fulfill({contentType:'text/css',body:''}));
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    const cd=await ctx.newCDPSession(p),safe=x=>cd.send('Emulation.setSafeAreaInsetsOverride',{insets:x});
    await safe({top:58,bottom:34,left:0,right:0});await p.goto(url);
    const f=await(await p.waitForSelector('#rw iframe')).contentFrame();
    async function check(w,h,logical,angle){
      await p.waitForFunction(({w,h,angle})=>{const b=document.querySelector('#rw'),f=b.querySelector('iframe'),r=b.getBoundingClientRect(),r2=f.getBoundingClientRect();return r.x===0&&r.y===0&&r.width===w&&r.height===h&&r2.x===0&&r2.y===0&&r2.width===w&&r2.height===h&&f.style.transform.includes(angle)},{w,h,angle},{timeout:5000});
      await f.waitForFunction(a=>['t','r','b','l'].every((s,i)=>getComputedStyle(document.documentElement).getPropertyValue('--safe-'+s).trim()===a[i]+'px'),logical,{timeout:5000});
      const o=await f.evaluate(()=>{const p=document.querySelector('#game').getBoundingClientRect();return {w:innerWidth,h:innerHeight,canvas:[p.width,p.height]}});
      assert.deepEqual(o.canvas,[o.w,o.h]);assert.deepEqual([o.w,o.h],[Math.max(w,h),Math.min(w,h)]);
    }
    await f.waitForSelector('.play');
    await check(390,844,[0,34,0,58],'rotate(90deg)');
    assert((await f.locator('.title-reset').evaluate(e=>e.getBoundingClientRect().right))<=844-34);
    await p.evaluate(()=>window.__mondoSetRot(1));await check(390,844,[0,58,0,34],'rotate(-90deg)');
    await p.evaluate(()=>window.__mondoSetRot(0));await check(390,844,[0,34,0,58],'rotate(90deg)');
    const play=await f.locator('.play').evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});
    await p.touchscreen.tap(390-play[1],play[0]);await f.waitForSelector('.home');
    await safe({top:0,bottom:21,left:47,right:47});await p.setViewportSize({width:844,height:390});await p.evaluate(()=>dispatchEvent(new Event('orientationchange')));
    await check(844,390,[0,47,21,47],'none');
    await f.locator('.sortie .primary').tap();await f.waitForFunction(()=>G.run?.time>0.5);
    const battle=await f.evaluate(()=>{const r=document.querySelector('#tPause').getBoundingClientRect();return {w:G.view.w,h:G.view.h,pauseRight:r.right,hudWidth:document.querySelector('#game-hud').width}});
    assert(battle.pauseRight<=844-47);assert.equal(battle.hudWidth,844*2);
    await safe({top:58,bottom:34,left:0,right:0});await p.setViewportSize({width:390,height:844});await p.evaluate(()=>dispatchEvent(new Event('orientationchange')));
    await check(390,844,[0,34,0,58],'rotate(90deg)');assert(await f.evaluate(()=>!!G.run));
    assert.deepEqual(errors,[]);
    console.log('PASS full visible viewport, asymmetric safe insets, flip/orientation, active run');
  }finally{await ctx.close()}
  // The regular landscape entry point should also retain the entire play field.
  const direct=await b.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:3,locale:'ja-JP',reducedMotion:'reduce'});
  try{
    await direct.route(/^https?:/,r=>r.request().url().startsWith(url)?r.continue():r.fulfill({contentType:'text/css',body:''}));
    const p=await direct.newPage(),cd=await direct.newCDPSession(p);
    await cd.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:47,right:47}});
    await p.goto(url);await p.waitForSelector('.play');
    assert.equal(await p.locator('#rw').count(),0);
    const c=await p.locator('#game').boundingBox();assert.deepEqual([c.x,c.y,c.width,c.height],[0,0,844,390]);
    await p.locator('.play').tap();await p.waitForSelector('.home');await p.locator('.sortie .primary').tap();await p.waitForFunction(()=>G.run?.time>0.5);
    assert((await p.locator('#tPause').boundingBox()).x<844-47);
    console.log('PASS initial landscape full game, notch-safe controls');
  }finally{await direct.close()}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';const b=await chromium.launch({headless:true,executablePath:process.env.DA_CHROME||undefined});try{await run(b,url)}finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
