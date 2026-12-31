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
 const sizes=[{w:844,h:390,ins:{top:0,bottom:21,left:47,right:47}}, {w:667,h:320,ins:{top:0,bottom:0,left:44,right:44}}, {w:568,h:320,ins:{top:0,bottom:0,left:44,right:44}}, {w:390,h:844,ins:{top:58,bottom:34,left:0,right:0}}, {w:1280,h:720,ins:{top:0,bottom:0,left:0,right:0}}];
 const issues=[];
 for(const {w,h,ins} of sizes){
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'});
  try {
   await ctx.route(/^https?:/,r=>r.request().url().startsWith(url)?r.continue():r.fulfill({contentType:'text/css',body:''}));
   const p=await ctx.newPage(), cd=await ctx.newCDPSession(p),errors=[];p.on('pageerror',e=>errors.push(e.message));await cd.send('Emulation.setSafeAreaInsetsOverride',{insets:ins});await p.goto(url);
   const f=w<h?await (await p.waitForSelector('#rw iframe')).contentFrame():p;
   await f.waitForSelector('.play');await f.evaluate(()=>{G.startRun('amber','mondstadt');G.debug.speed=1;G.debug.spawnStop(true);G.run.enemies.length=0;G.run.kills=123456;G.run.mora=1234567;});
   await f.locator('#tPause').tap();await f.waitForSelector('.pause-panel');await p.waitForTimeout(420);
   async function measure(stage){
    const q=await f.evaluate(()=>{
     const panel=document.querySelector('.pause-panel'), body=panel.querySelector('.pause-body'), foot=panel.querySelector('.g-foot'), get=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}}, safe=k=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-'+k))||0;
     const bounds={left:safe('l'),right:innerWidth-safe('r'),top:safe('t'),bottom:innerHeight-safe('b')};
     const buttons=[...foot.querySelectorAll('button')].map(b=>{const text=b.lastElementChild,r=get(b),label=get(text);return {name:text.textContent,r,label,inside:label.left>=r.left+2&&label.right<=r.right-2&&label.top>=r.top&&label.bottom<=r.bottom}});
     const br=get(body);body.scrollTop=body.scrollHeight;const last=get(body.querySelector('.stats .stat:last-child'));const reached=last.bottom<=br.bottom+2&&body.scrollTop>=0;body.scrollTop=0;
     return {panel:get(panel),foot:get(foot),body:br,bounds,buttons,reached,hOverflow:body.scrollWidth-body.clientWidth,scrollHeight:body.scrollHeight,clientHeight:body.clientHeight,inner:[innerWidth,innerHeight]};
    });
    const safe=(r,b)=>r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1;
    const bad=!safe(q.panel,q.bounds)||!safe(q.foot,q.panel)||q.buttons.some(b=>!safe(b.r,q.panel)||!safe(b.r,q.bounds)||!b.inside)||!q.reached||q.hOverflow>1||q.clientHeight<80;
    console.log(w,h,stage,JSON.stringify(q),bad?'FAIL':'PASS');
    if(bad)issues.push([w,h,stage]);
    if(process.env.PAUSE_SCREENSHOTS)await p.screenshot({path:'/tmp/pause-'+w+'x'+h+'-'+stage+'.png',scale:'css'});
   }
   await measure('early');
   if(w===844||w===390){
    const br=await f.locator('.pause-body').evaluate(e=>{const r=e.getBoundingClientRect();return [r.left+r.width*.75,r.top+r.height*.80,Math.min(75,r.height*.55)]});
    const fire=(type,y)=>{const a=w<h?w-y:br[0],b=w<h?br[0]:y;return cd.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:a,y:b,id:1}]})};
    await fire('touchStart',br[1]);for(let i=1;i<=5;i++){await fire('touchMove',br[1]-br[2]*i/5);await p.waitForTimeout(25)}await fire('touchEnd',br[1]-br[2]);await p.waitForTimeout(180);
    assert((await f.locator('.pause-body').evaluate(e=>e.scrollTop))>15,'touch scroll of pause body');
    console.log('PASS',w,h,'pause touch scroll');
   }
   await f.locator('.pause-panel .g-foot button').first().tap();await f.waitForFunction(()=>!G.run.pauses.has('menu'));await f.waitForSelector('.pause-panel',{state:'detached'});
   await f.evaluate(()=>{for(const k of Object.keys(G.upgrades).slice(0,25))G.run.levels[k]=1;});
   await f.locator('#tPause').tap();await f.waitForSelector('.pause-panel');await p.waitForTimeout(420);await measure('late');
   if(w===568||w===844){
    for(const [index,sel] of [[1,'.book-panel'],[2,'.set-panel'],[3,'.conf-panel']]){
     await f.locator('.pause-panel .g-foot button').nth(index).tap();await f.waitForSelector(sel);await p.waitForTimeout(420);
     const ok=await f.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect(),safe=k=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-'+k))||0;return r.left>=safe('l')&&r.right<=innerWidth-safe('r')&&r.top>=safe('t')&&r.bottom<=innerHeight-safe('b')});
     assert(ok,'nested pause modal fits: '+sel);
     await f.locator(sel+' [data-back]').tap();await f.waitForSelector(sel,{state:'detached'});assert(await f.evaluate(()=>G.run.pauses.has('menu')));
    }
    console.log('PASS',w,h,'book/settings/return confirmation and cancel');
   }
   await f.locator('.pause-panel .g-foot button').first().tap();await f.waitForFunction(()=>!G.run.pauses.has('menu'));await f.waitForSelector('.pause-panel',{state:'detached'});
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
 assert.deepEqual(issues,[],'pause content fits safe viewport; all controls and scrollable stats are reachable');
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';const b=await chromium.launch({headless:true,executablePath:process.env.DA_CHROME||undefined});try{await run(b,url)}finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
