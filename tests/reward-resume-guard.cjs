'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{const b=await chromium.launch({executablePath:process.env.DA_CHROME||undefined,args:['--no-sandbox']});
try {
  const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  await p.waitForSelector('.play');
  await p.evaluate(()=>{G.startRun('amber','mondstadt');G.debug.speed=0;G.debug.spawnStop(true);G.run.enemies.length=0;G.run.pickups.length=0;G.run.player.invuln=0;G.run.player.hp=1;G.progression.addXp(G.run,G.run.player.xpNeed);G.game.step(1/60)});
  await p.waitForSelector('.pg-lvup .pg-cards.ready');await p.locator('.pg-lvup [data-pick]').first().tap();await p.waitForFunction(()=>!G.game.isPaused());
  const immediate=await p.evaluate(()=>{const R=G.run,before=R.player.hp,shield=R.player.shield;return {guard:R.player.invuln,damage:G.player.hurt(R,1e6,{kind:'test'}),hp:R.player.hp,before,shield,afterShield:R.player.shield}});
  assert(immediate.guard>=.499);assert.equal(immediate.damage,0);assert.equal(immediate.hp,immediate.before);assert.equal(immediate.afterShield,immediate.shield);
  console.log('PASS tap-select, immediate hit blocked');
  const elapsed=await p.evaluate(()=>{const R=G.run;for(let i=0;i<29;i++)G.game.step(1/60);const early=G.player.hurt(R,1e6,{kind:'test'});for(let i=0;i<2;i++)G.game.step(1/60);return {early,guard:R.player.invuln,damage:G.player.hurt(R,10,{kind:'test'})}});
  assert.equal(elapsed.early,0);assert(elapsed.guard<1e-6);assert(elapsed.damage>0);console.log('PASS protected through 29 ticks, damage after 0.5s');
  // Check actual multi-level selection, a stacked pause and repeated nonreward resume.
  await p.evaluate(()=>{const R=G.run;R.player.hp=R.player.maxHp;R.player.invuln=0;G.progression.addXp(R,R.player.xpNeed+G.data.xpNeed(R.player.level+1));G.game.step(1/60)});
  await p.waitForSelector('.pg-lvup:not(.closing) .pg-cards.ready');await p.locator('.pg-lvup:not(.closing) [data-pick]').first().tap();await p.waitForFunction(()=>!G.game.isPaused());
  await p.evaluate(()=>G.game.step(1/60));await p.waitForSelector('.pg-lvup:not(.closing) .pg-cards.ready');
  await p.evaluate(()=>{G.game.pause('test-stack');G.run.player.invuln=0});await p.locator('.pg-lvup:not(.closing) [data-pick]').first().tap();await p.waitForFunction(()=>!G.run.pauses.has('levelup'));
  const stack=await p.evaluate(()=>{const R=G.run;for(let i=0;i<60;i++)G.game.step(1/60);G.game.resume('test-stack');const after=R.player.invuln;for(let i=0;i<31;i++)G.game.step(1/60);G.game.pause('menu');G.game.resume('menu');G.game.resume('levelup');return {after,ordinary:R.player.invuln,paused:G.game.isPaused()}});
  assert(stack.after>=.499);assert(stack.ordinary<1e-6);assert.equal(stack.paused,false);console.log('PASS repeated level selections, stacked pause, no ordinary pause abuse');
  // Chest returns grant the same protection; preserve longer burst/revive guard.
  await p.evaluate(()=>{const R=G.run;R.player.hp=R.player.maxHp;R.player.invuln=1.7;G.progression.openChest(R,'common')});
  await p.waitForSelector('.pg-chest:not(.closing)');
  if(await p.locator('.pg-choice .pg-cards.ready [data-pick]').count())await p.locator('.pg-choice .pg-cards.ready [data-pick]').first().tap();
  await p.locator('.pg-chest:not(.closing) .pg-close.show button').tap();await p.waitForFunction(()=>!G.game.isPaused());
  assert((await p.evaluate(()=>G.run.player.invuln))>=1.699);
  await p.evaluate(()=>{G.run.player.invuln=0;G.progression.openChest(G.run,'common')});
  await p.waitForSelector('.pg-chest:not(.closing)');
  if(await p.locator('.pg-choice .pg-cards.ready [data-pick]').count())await p.locator('.pg-choice .pg-cards.ready [data-pick]').first().tap();
  await p.locator('.pg-chest:not(.closing) .pg-close.show button').tap();await p.waitForFunction(()=>!G.game.isPaused());
  assert((await p.evaluate(()=>G.run.player.invuln))>=.499);console.log('PASS chest return, stronger existing guard preserved');
  assert.deepEqual(errors,[]);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
