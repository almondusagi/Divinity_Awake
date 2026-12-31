'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
const entry=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
(async()=>{const b=await chromium.launch({executablePath:process.env.DA_CHROME||undefined,args:['--no-sandbox']});
try {
const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));await p.goto(entry);await p.waitForSelector('.play');
const report=await p.evaluate(()=>{
 const P=G.progression, S=G.save.data, U=G.upgrades, V=G.skillPreview, chars=G.data.roster.filter(k=>G.data.characters[k].implemented);
 const missing=Object.keys(U).filter(k=>!V.keys().includes(k)),extra=V.keys().filter(k=>!U[k]),bad=[];let cases=0;
 S.metaV6=true;const make=(id)=>{const R={charId:id,char:G.data.characters[id],levels:{},evolved:{},buffs:{},wstate:{},player:{hp:100,maxHp:100},time:450,mora:100};R.stats=P.computeStats(R);return R};
 for(const c of [0,1,6]){
  S.constellation=Object.fromEntries(chars.map(k=>[k,c]));
  S.metaC=Object.fromEntries(chars.map(k=>[k,c===6?{n_sp:2,n_ks:1,n_dmg:2,s_dmg:2,s_sp:2,s_ks:1,q_dmg:2,power:4,crit_rate:4}:{}]));
  for(const id of chars){
   const R=make(id);if(c===6){R.buffs={ngC6Until:500,burstBuffUntil:500};R.wstate={xqBurstUntil:500};R.levels={attack:2,launcher_pyro:2,launcher_hydro:1};R.stats=P.computeStats(R)}
   for(const k of Object.keys(U)){
    const up=U[k];if(up.char&&up.char!==id)continue;
    const base={...R,levels:{...R.levels},evolved:{...R.evolved}};
    if(up.cat==='evo')for(const q of up.requires)base.levels[q]=U[q].max;
    for(let l=1;l<=up.max;l++){
      base.levels[k]=l-1;
      const before=JSON.stringify({levels:base.levels,evolved:base.evolved,stats:base.stats,buffs:base.buffs,time:base.time});
      try{const e=V.describe(base,k,l),t=V.format(e),now=V.current(base,k,l);cases++;
        if(!e.rows.length&&!e.notes.length||/NaN|undefined|\d\s*→\s*\d/.test(t+now)||e.rows.some(x=>!Number.isFinite(x.after)))bad.push({id,c,k,l,t,e});
        if(before!==JSON.stringify({levels:base.levels,evolved:base.evolved,stats:base.stats,buffs:base.buffs,time:base.time}))bad.push({key:k,error:'mutated preview'});
      }catch(err){bad.push({id,c,k,l,error:String(err)})}
    }
   }
  }
 }
 S.metaC={};S.constellation={amber:1};const R=make('amber'),arrow=V.describe(R,'amber_arrows',1),power=V.describe(R,'amber_normal',1);
 S.constellation={ningguang:6,xingqiu:6,chongyun:6};S.metaC={ningguang:{n_sp:2,n_ks:1},xingqiu:{n_sp:2},chongyun:{n_sp:2}};
 const ng=make('ningguang');ng.buffs={ngC6Until:500};const ngCount=V.describe(ng,'ng_gems',1);
 const xq=make('xingqiu'),xqCount=V.describe(xq,'xq_blades',1),cy=make('chongyun'),cyCount=V.describe(cy,'cy_burst',3);
 return {missing,extra,bad,cases,arrow,power,ngCount,xqCount,cyCount,keys:V.keys().length};
});
console.log('audit',JSON.stringify({...report,bad:report.bad.slice(0,10)}));assert.deepEqual(report.missing,[]);assert.deepEqual(report.extra,[]);assert.deepEqual(report.bad,[]);assert.equal(report.arrow.rows[0].before,2);assert.equal(report.arrow.rows[0].after,3);assert.equal(report.arrow.rows[0].delta,'+1本');assert.equal(report.power.rows[0].delta,'+35%');assert.equal(report.power.rows[0].total,'135%');assert.equal(report.ngCount.rows[0].change,3);assert.equal(report.xqCount.rows[0].change,1);assert.equal(report.cyCount.rows.find(x=>x.label==='霊刃の数').after,5);
console.log('PASS all catalogue keys, every level, applicable characters and C0/C1/C6 builds');
// User's reported real scenario: actual card and actual post-pick projectiles.
await p.evaluate(()=>{G.save.data.metaC={};G.save.data.constellation={amber:1};G.startRun('amber','mondstadt');G.debug.speed=0;G.debug.spawnStop(true);G.run.enemies.length=0;G.run.pickups.length=0;G.progression.addXp(G.run,G.run.player.xpNeed);G.game.step(1/60)});
await p.waitForSelector('.pg-lvup .pg-cards.ready');const arrow=p.locator('.pg-lvup [data-pick=amber_arrows]');assert.match(await arrow.locator('.pg-desc').innerText(),/矢の本数\s*\+1本[\s\S]*計\s*3本/);
if(process.env.VISUAL_DIR){fs.mkdirSync(process.env.VISUAL_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.VISUAL_DIR,'amber-c1.png'),scale:'css'})}
await arrow.tap();await p.waitForFunction(()=>!G.game.isPaused());
const shot=await p.evaluate(()=>{const R=G.run,e=G.enemies.spawn(R,'swift',R.player.x+1,R.player.y,{hpMul:1000});e.spawnT=0;R.grid.clear();R.grid.insert(e);let count=0;const orig=G.weapons.fire;const original=G.weapons.kits.amber.update;G.weapons.fire=function(R,o){if(o.src==='amber_normal')count++;return orig(R,o)};try{R.wstate.arrowT=0;original(R,1/60)}finally{G.weapons.fire=orig}return {count,level:R.levels.amber_arrows,planned:G.amber.arrowCounts(R).total}});
assert.deepEqual(shot,{count:3,level:1,planned:3});console.log('PASS actual C1 card selection fires three arrows');
const chest=await p.evaluate(()=>{const R=G.run;R.time=320;G.u.seed(80);const got=G.progression.rollChest(R,'exquisite');return got.filter(g=>!g.choice).map(g=>({key:g.key,recorded:!!g.effect,level:g.level,text:G.skillPreview.format(g.effect)}))});
assert(chest.length>0&&chest.every(g=>g.recorded&&!/NaN|undefined/.test(g.text)));console.log('PASS chest result stores acquisition snapshot',chest.map(g=>g.key));
assert.deepEqual(errors,[]);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
