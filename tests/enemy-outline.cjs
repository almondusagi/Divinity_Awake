/* Verify outlines are visible on actual enemy draws at mobile world resolution. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const entry=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files'],executablePath:process.env.DA_CHROME||undefined});
 try {
 const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 await context.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(entry);await page.waitForSelector('.play');
 const result=await page.evaluate(()=>{
  G.startRun('amber','mondstadt');G.debug.speed=0;G.debug.spawnStop(true);G.quality.auto=false;G.render.setQuality(2);
  const R=G.run;R.enemies.length=0;R.pickups.length=0;G.fx.clear();
  const original=G.enemyFx.outlineSheet, records=[];
  G.enemyFx.outlineSheet=function(atlas,color){const s=original(atlas,color);records.push({atlas,color,s});return s};
  const c=document.createElement('canvas');c.width=256;c.height=256;const x=c.getContext('2d');
  const kinds=['mote','swift','spitter','shielder','binder','elite','ruin','venti'];
  const enemies=kinds.map(k=>{const e=G.enemies.spawn(R,k,0,0);if(!e)throw Error(k);e.spawnT=0;e.anim.t=0;e.anim.state='idle';e.pose=null;return e});
  function draw(e,quality){
   G.render.setQuality(quality);records.length=0;
   x.resetTransform();x.clearRect(0,0,c.width,c.height);x.setTransform(32,0,0,32,128,200);
   G.enemies.drawEnemy(x,e);
   return {n:records.length,colors:records.map(r=>r.color),alpha:x.globalAlpha,cache:records[0]?.s===records[1]?.s};
  }
  const regular=enemies.map(e=>draw(e,2));const low=enemies.map(e=>draw(e,0));
  const champion=G.enemies.spawn(R,'swift',0,0,{champion:true});champion.spawnT=0;
  const champ=draw(champion,2);champion.enraged=true;const enraged=draw(champion,2);
  const normal=enemies[0];normal.pose='raise';normal.stT=.2;const attacking=draw(normal,2);
  normal.pose=null;normal.spawnT=normal.spawnDur*.5;const spawning=draw(normal,2);
  normal.spawnT=0;normal.frozenUntil=R.time+10;const frozen=draw(normal,2);
  const a=original('slime','#512868'),b=original('slime','#512868');
  const pixels=a.c.getContext('2d').getImageData(0,0,a.c.width,a.c.height).data;let dark=0,purple=0,bright=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>210){if(pixels[i]<40&&pixels[i+1]<30&&pixels[i+2]>30&&pixels[i+2]<60)dark++;if(pixels[i]>=65&&pixels[i]<=100&&pixels[i+1]>=25&&pixels[i+1]<=65&&pixels[i+2]>90&&pixels[i+2]<125)purple++;if(pixels[i]>180||pixels[i+1]>180||pixels[i+2]>180)bright++}
  return {regular,low,champ,enraged,attacking,spawning,frozen,cache:a===b,dark,purple,bright,padRatio:a.r};
 });
 console.log(JSON.stringify(result));
 assert(result.regular.every(r=>r.n===1&&r.alpha===1),'all enemy classes get exactly one outline draw');
 assert(result.low.every(r=>r.n===1),'outlines are essential, even on low quality');
 assert.deepEqual(result.regular[0].colors,['#512868']);
 assert.deepEqual(result.champ.colors,['#60416b']);assert.deepEqual(result.enraged.colors,['#70294f']);
 assert.equal(result.attacking.n,1);assert.equal(result.frozen.n,1);assert.equal(result.spawning.n,0);
 assert(result.cache&&result.dark>500&&result.purple>500&&result.bright===0&&result.padRatio<0.06,'cached thin near-black purple with subtle violet outer edge');
 assert.deepEqual(errors,[]);
 console.log('PASS all enemy classes, low quality, attack/freeze, portal, elite colors, thin dark-violet aura and cache');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
