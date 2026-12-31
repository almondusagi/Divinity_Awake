'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
(async()=>{const b=await chromium.launch({executablePath:process.env.DA_CHROME||undefined,args:['--no-sandbox']});
try{
const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'});
const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));
await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);await p.waitForSelector('.play');
const keys=await p.evaluate(()=>{G.progressionUI.ensureCss();G.startRun('amber','mondstadt');G.debug.speed=0;G.debug.spawnStop(true);G.save.data.constellation={amber:6,xingqiu:6,chongyun:6,ningguang:6};return G.skillPreview.keys()});
const out=process.env.VISUAL_DIR;if(out)fs.mkdirSync(out,{recursive:true});
let bad=[],count=0;
for(const [width,height] of [[844,390],[667,320],[568,320]]){
await p.setViewportSize({width,height});await p.waitForTimeout(150);
for(let i=0;i<keys.length;i+=4){
  const group=keys.slice(i,i+4);
  await p.evaluate(group=>{
    document.querySelector('#test-skill-cards')?.remove();
    const ov=document.createElement('div');ov.id='test-skill-cards';ov.className='pg-ov pg-lvup still';ov.innerHTML='<div class="pg-lvtitle"><h2>LEVEL UP!</h2><div class="pg-lvnum">Lv.10 → Lv.11</div></div><div class="pg-cards ready"></div><div class="pg-foot"><button class="pg-btn">引き直す</button><span class="pg-tip">1枚タップして獲得</span></div>';document.body.append(ov);
    const box=ov.querySelector('.pg-cards');
    for(const k of group){const up=G.upgrades[k],id=up.char||'amber',R={...G.run,charId:id,char:G.data.characters[id],levels:{},evolved:{},buffs:{},wstate:{}};if(up.cat==='evo')for(const q of up.requires)R.levels[q]=G.upgrades[q].max;R.stats=G.progression.computeStats(R);const card=G.progressionUI.makeCard(R,k,{num:1});card.dataset.key=k;box.append(card)}
  },group);
  await p.waitForTimeout(180);
  const sizes=await p.evaluate(()=>[...document.querySelectorAll('#test-skill-cards .pg-card')].map(c=>{
     const body=c.querySelector('.pg-body'),desc=c.querySelector('.pg-desc'),r=c.getBoundingClientRect(),d=desc.getBoundingClientRect(),br=body.getBoundingClientRect(),last=body.lastElementChild.getBoundingClientRect(),f=parseFloat(getComputedStyle(desc).fontSize);return {k:c.dataset.key,font:f,over:body.scrollHeight-body.clientHeight,horizontal:desc.scrollWidth-desc.clientWidth,outside:r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1,descClip:d.bottom>br.bottom+1,lastClip:last.bottom>br.bottom+1}}));
  count+=sizes.length;const fails=sizes.filter(x=>x.over>1||x.horizontal>1||x.outside||x.descClip||x.lastClip||x.font<9);
  if(fails.length)bad.push({width,height,group,fails});
  if(out&&(fails.length||group.includes('xq_burst')||group.includes('amber_arrows')||group.includes('evo_launcher_dendro')))await p.screenshot({path:path.join(out,width+'-'+i+'.png'),scale:'css'});
}}
await p.evaluate(()=>document.querySelector('#test-skill-cards')?.remove());
for(const [width,height] of [[844,390],[568,320]]){
 await p.setViewportSize({width,height});await p.waitForTimeout(180);
 await p.evaluate(()=>{
  const R=G.run,ks=['amber_normal','amber_burst','launcher_geo','launcher_hydro','evo_launcher_dendro'];
  const got=ks.map(k=>{const up=G.upgrades[k],A={...R,levels:{},evolved:{},buffs:{},wstate:{}};if(up.cat==='evo')for(const q of up.requires)A.levels[q]=G.upgrades[q].max;A.stats=G.progression.computeStats(A);return {key:k,level:1,isNew:true,rarity:up.rarity,evo:up.cat==='evo',effect:G.skillPreview.describe(A,k,1)}});
  G.ui.chest(R,'luxurious',ks,100,()=>{},got);
 });
 await p.waitForSelector('.pg-slot.instant .pg-card');await p.waitForTimeout(200);
 const sizes=await p.evaluate(()=>[...document.querySelectorAll('.pg-chest .pg-slot .pg-card')].map(c=>{const body=c.querySelector('.pg-body'),desc=c.querySelector('.pg-desc'),r=c.getBoundingClientRect();return {text:desc.innerText,font:parseFloat(getComputedStyle(desc).fontSize),over:body.scrollHeight-body.clientHeight,horizontal:desc.scrollWidth-desc.clientWidth,outside:r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1}}));
 count+=sizes.length;const fails=sizes.filter(x=>x.over>1||x.horizontal>1||x.outside||x.font<9);if(fails.length)bad.push({width,height,chest:true,fails});
 if(out)await p.screenshot({path:path.join(out,width+'-chest.png'),scale:'css'});
 await p.locator('.pg-close.show .pg-btn').tap();await p.waitForSelector('.pg-chest',{state:'detached'});
}
console.log(JSON.stringify({count,bad},null,2));assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
