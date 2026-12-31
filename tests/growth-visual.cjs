'use strict';
/* Visual clipping regression: real mobile/rotated frames, animated badge peak,
   sticky detail after scroll, tabs and related panels. Save screenshots for review. */
const assert=require('node:assert/strict'),{chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(f,(err,d)=>err?res.writeHead(404).end():res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}).end(d));});
const out=process.env.VISUAL_DIR||'/tmp/growth-visual';fs.mkdirSync(out,{recursive:true});
const problems=[];
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';const b=await chromium.launch({executablePath:process.env.DA_CHROME||undefined,args:['--no-sandbox']});
try{for(const [w,h,ins] of [[390,844,{top:58,bottom:34,left:0,right:0}],[844,390,{top:0,bottom:21,left:47,right:47}],[667,320,{top:0,bottom:0,left:44,right:44}],[568,320,{top:0,bottom:0,left:44,right:44}]]){
 if(process.env.VISUAL_SIZES&&!process.env.VISUAL_SIZES.split(',').includes(w+'x'+h))continue;
 const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ja-JP'});
 await ctx.route(/^https?:/,r=>r.request().url().startsWith(url)?r.continue():r.fulfill({contentType:'text/css',body:''}));
 const p=await ctx.newPage(),cd=await ctx.newCDPSession(p),errors=[];p.on('pageerror',e=>errors.push(e.message));await cd.send('Emulation.setSafeAreaInsetsOverride',{insets:ins});await p.goto(url);
 const f=w<h?await (await p.waitForSelector('#rw iframe')).contentFrame():p.mainFrame(),tag=w+'x'+h;
 const shot=async n=>{if(process.env.VISUAL_CAPTURE)await p.screenshot({path:path.join(out,tag+'-'+n+'.png'),scale:'css'})};
 const tap=async sel=>{const e=f.locator(sel).first(),q=await e.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});await p.touchscreen.tap(...(w<h?[w-q[1],q[0]]:q))};
 await f.waitForSelector('.play');await f.evaluate(()=>{G.save.data.mora=276;G.save.data.metaV6=true;G.save.data.metaC={amber:{power:2}};G.save.write()});await p.waitForTimeout(1600);await shot('title');
 await tap('.title-menu button:nth-child(1)');await f.waitForSelector('.home');await f.waitForFunction(()=>!document.querySelector('.gust'));await p.waitForTimeout(700);await shot('home');
 await tap('.growth-entry');await f.waitForSelector('.growth-screen');await p.waitForTimeout(400);await shot('map');
 const mapFit=await f.evaluate(()=>{const a=document.querySelector('.growth-content').getBoundingClientRect(),b=document.querySelector('.st-map').getBoundingClientRect();return {width:innerWidth,bottom:b.bottom,limit:a.bottom}});console.log(tag,'map',JSON.stringify(mapFit));if(mapFit.width<=670&&mapFit.bottom>mapFit.limit+1)problems.push(tag+' compact map bottom clipped');
 await tap('[data-view=list]');await f.waitForSelector('.pg-metap.is-list');await p.waitForTimeout(380);
 // Seek the ongoing badge animation to its maximum geometry (or its new
 // non-geometric glow). The border must not be overdrawn by a pseudo-element.
 const initial=await f.evaluate(()=>{const s=document.querySelector('.growth-content'),info=document.querySelector('.st-info'),badge=document.querySelector('.st-can'),head=document.querySelector('.pg-metap .pg-ph');for(const a of badge?.getAnimations()||[]){a.pause();a.currentTime=700}const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};const c=getComputedStyle(info,'::before');return {scroll:box(s),info:box(info),badge:badge&&box(badge),head:box(head),pseudo:{content:c.content,top:c.top,height:c.height},overflow:s.scrollWidth-s.clientWidth,bodyH:s.clientHeight}});
 console.log(tag,'initial',JSON.stringify(initial));if(!initial.badge||initial.badge.w<1)problems.push(tag+' badge unavailable');else if(initial.badge.bottom>initial.info.y-7)problems.push(tag+' badge overlaps sticky border/shadow');if(initial.pseudo.content!=='none'&&initial.pseudo.content!=='normal')problems.push(tag+' pseudo covers top border');if(initial.overflow>1)problems.push(tag+' horizontal overflow');await shot('list-pulse');
 await f.evaluate(()=>{document.querySelector('.growth-content').scrollTop=160});await p.waitForTimeout(180);const sticky=await f.evaluate(()=>{const s=document.querySelector('.growth-content'),i=document.querySelector('.st-info'),a=s.getBoundingClientRect(),b=i.getBoundingClientRect(),shelf=i.parentElement.getBoundingClientRect();return {top:a.top,infoTop:b.top,infoBottom:b.bottom,bottom:a.bottom,shelfTop:shelf.top,shelfBottom:shelf.bottom,scroll:s.scrollTop}});console.log(tag,'sticky',JSON.stringify(sticky));if(sticky.scroll>0&&(sticky.infoTop<sticky.top+2||sticky.shelfTop>sticky.top+2))problems.push(tag+' sticky border clipped or content above shelf');if(sticky.infoBottom>sticky.bottom+1)problems.push(tag+' sticky details clipped');await shot('list-scroll');
 await f.evaluate(()=>{document.querySelector('.growth-content').scrollTop=0});await tap('[data-tab=const]');await p.waitForTimeout(400);await shot('constellation');
 // Check that the visible framed constellation and header fit within the card,
 // allowing only the outer scroll viewport to intentionally clip below its fold.
 const constBounds=await f.evaluate(()=>{const s=document.querySelector('.growth-content'),i=document.querySelector('.pg-cinfo'),r=s.getBoundingClientRect(),b=i.getBoundingClientRect();return {overflow:s.scrollWidth-s.clientWidth,infoX:b.x,infoRight:b.right,left:r.left,right:r.right}});if(constBounds.overflow>1||constBounds.infoX<constBounds.left-1||constBounds.infoRight>constBounds.right+1)problems.push(tag+' constellation horizontal clip');console.log(tag,'constellation',JSON.stringify(constBounds));
 await tap('.growth-top [data-back]');await f.waitForSelector('.home');await p.waitForTimeout(400);
 for(const tab of ['relic','book','rec','adv']){await tap('.home [data-tab='+tab+']');await p.waitForTimeout(380);await shot('home-'+tab);const q=await f.evaluate(()=>{const x=document.querySelector('#home-content');return {overflow:x.scrollWidth-x.clientWidth,w:x.clientWidth}});console.log(tag,tab,JSON.stringify(q));if(q.overflow>2)problems.push(tag+' '+tab+' horizontal overflow')}
 // Actual combat overlay, pause and settings. One size is sufficient for the
 // reward animation review; separate pause/viewport regressions cover all sizes.
 if(w===390||w===568){
   await f.evaluate(()=>{G.startRun('amber','mondstadt');G.debug.speed=0;G.debug.spawnStop(true);G.run.enemies.length=0;G.run.pickups.length=0;});
   await p.waitForTimeout(350);await shot('combat');
   const overlap=await f.evaluate(()=>{const hint=document.querySelector('.run-hint');if(!hint)return [];const a=hint.getBoundingClientRect();return [...document.querySelectorAll('#touch .t-btn')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&a.left<r.right&&a.right>r.left&&a.top<r.bottom&&a.bottom>r.top}).map(e=>e.id)});console.log(tag,'hint overlaps',overlap);if(overlap.length)problems.push(tag+' tutorial overlaps control '+overlap.join(','));
   await f.evaluate(()=>{G.progression.addXp(G.run,G.run.player.xpNeed);G.game.step(1/60)});await f.waitForSelector('.pg-lvup .pg-cards.ready');await shot('levelup');
   const cb=await f.evaluate(()=>{const a=document.querySelector('.pg-ov');const ov=a.getBoundingClientRect();return [...a.querySelectorAll('.pg-cards .pg-card')].map(c=>{const r=c.getBoundingClientRect(),body=c.querySelector('.pg-body'),bb=body.getBoundingClientRect();return {card:r.left>=ov.left-1&&r.right<=ov.right+1&&r.top>=ov.top-1&&r.bottom<=ov.bottom+1,bodyOverflow:body.scrollHeight-body.clientHeight,desc:body.innerText}})});console.log(tag,'reward',JSON.stringify(cb));if(cb.some(c=>!c.card||c.bodyOverflow>2))problems.push(tag+' reward card clipping');
   await tap('.pg-lvup [data-pick]');await f.waitForFunction(()=>!G.game.isPaused());await f.evaluate(()=>{G.bus.emit('requestPause')});await f.waitForSelector('.pause-panel');await p.waitForTimeout(400);await shot('pause');
   await tap('.pause-panel .g-foot button:nth-child(3)');await f.waitForSelector('.set-panel');await p.waitForTimeout(350);await shot('settings');
 }
 assert.deepEqual(errors,[]);await ctx.close();
}console.log('problems',JSON.stringify(problems));assert.deepEqual(problems,[]);
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
