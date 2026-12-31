/* node tests/crisp-text.cjs — verifies what canvas actually draws text and
   that the adaptive world resolution, late draw order and idle paths remain intact. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
async function run(browser,dpr){
  const ctx=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:dpr,isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'});
  try{
    await ctx.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.goto(url);await page.waitForSelector('.play');
    const result=await page.evaluate(()=>{
      G.startRun('amber','mondstadt');G.debug.speed=0;G.debug.spawnStop(true);G.quality.auto=false;G.render.setQuality(2);
      G.fx.clear();G.fx.debugFreeze=true;const R=G.run;R.enemies.length=0;R.pickups.length=0;
      const calls=[],texts=[];
      const wrap=(obj,key,name)=>{const orig=obj[key];obj[key]=function(c,...args){calls.push([name,c.canvas.id,c.canvas.width,c.getTransform().a]);return orig.call(this,c,...args)}};
      wrap(G.fx,'drawNumbers','numbers');wrap(G.player,'drawFocus','focus');wrap(G.enemies,'drawAir','danger');wrap(G.fx,'drawScreen','screen');wrap(G.hud,'draw','hud');
      const origText=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(t,...a){if(this.canvas.id)texts.push([String(t),this.canvas.id,this.canvas.width]);return origText.call(this,t,...a)};
      function draw(){
        calls.length=0;texts.length=0;G.render.drawRun(G.view.ctx);
        return {calls:calls.slice(),texts:texts.slice(),worldWidth:G.view.canvas.width,hudWidth:document.querySelector('#game-hud').width};
      }
      const idle=draw();
      G.fx.number(3,-2,1234,{element:'pyro',crit:true,reaction:'蒸発'});
      G.fx.reactionText(-4,-2,'過負荷','#ffa66b');G.fx.step(.18);
      const active=draw();
      // The actual helper used by the safe-zone and evolution labels.
      const origLoot=G.loot.draw;
      G.loot.draw=c=>{origLoot(c);c.save();c.font='bold 0.6px sans-serif';c.fillStyle='#fff';G.render.worldLabel(c,'安全',-3,0);G.render.worldLabel(c,'進化！',3,0,true);c.restore()};
      G.fx.clear();const cues=draw();G.loot.draw=origLoot;
      G.fx.clear();G.fx.cutin('amber','元素爆発テスト');
      for(let i=0;i<7;i++)G.fx.step(.05);
      const cut=draw();
      G.fx.clear();G.fx.bossIntro({x:4,y:0,def:{name:'ボス名テスト',bossTitle:'強敵テスト',final:false}});
      for(let i=0;i<15;i++)G.fx.step(.05);
      const boss=draw();
      G.fx.clear();const cleared=draw();
      CanvasRenderingContext2D.prototype.fillText=origText;
      return {idle,active,cues,cut,boss,cleared};
    });
    const width=844,hi=dpr>1?1688:844, target=dpr>1?'game-hud':'game';
    assert.equal(result.idle.calls[0][1],'game');assert.equal(result.cleared.calls[0][1],'game');
    for(const stage of [result.active,result.cues,result.cut,result.boss]){
      assert.equal(stage.worldWidth,width);assert.equal(stage.hudWidth,hi);
      assert.deepEqual(stage.calls.map(c=>c[0]),['numbers','focus','danger','screen','hud']);
      assert(stage.calls.slice(0,4).every(c=>c[1]===target&&c[2]===hi));
    }
    for(const word of ['安全','進化！'])assert(result.cues.texts.some(t=>t[0]===word&&t[1]===target));
    assert(result.cut.texts.some(t=>t[0]==='元素爆発テスト'&&t[1]===target));
    assert(result.boss.texts.some(t=>t[0].includes('強敵テスト')&&t[1]===target));
    assert.deepEqual(errors,[]);
    console.log('PASS DPR',dpr,'sharp numbers, cues, cut-in/boss labels, hazard order, idle fallback');
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DA_CHROME||undefined});try{await run(b,3);await run(b,1)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
