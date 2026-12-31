/* node tests/touch-scroll.cjs — logical game-axis scroll regression + C6 stats. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const entry=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
async function run(browser,portrait){
  const W=portrait?375:700,H=portrait?700:375;
  const ctx=await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:3,hasTouch:true,isMobile:true,locale:'ja-JP',reducedMotion:'reduce'});
  const errors=[];await ctx.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  try{
    await page.goto(entry);
    const frame=portrait?await(await page.waitForSelector('#rw iframe')).contentFrame():page.mainFrame();
    const outer=([x,y])=>portrait?[W-y,x]:[x,y];
    const tapAt=async p=>page.touchscreen.tap(...outer(p));
    const center=async sel=>frame.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});
    const tap=async sel=>tapAt(await center(sel));
    await frame.waitForSelector('.play');
    // Check actual stat computation (not just descriptions) in a test save.
    const stats=await frame.evaluate(()=>{
      const P=G.progression, S=G.save.data, old=S.constellation;
      const calc=(id,c,buffs={},time=1)=>{S.constellation={[id]:c};return P.computeStats({charId:id,char:G.data.characters[id],levels:{},evolved:{},buffs,time,player:{}})};
      try{
        const a5=calc('amber',5,{burstBuffUntil:10}),a6=calc('amber',6),buff=calc('amber',6,{burstBuffUntil:10}),exp=calc('amber',6,{burstBuffUntil:10},10);
        const cy5=calc('chongyun',5),cy6=calc('chongyun',6);
        return {a5:[a5.atk,a5.speed],a6:[a6.atk,a6.speed],buff:[buff.atk/a6.atk,buff.speed/a6.speed],exp:[exp.atk,exp.speed],
          cy:[cy6.cyBurstMul/cy5.cyBurstMul,(cy6.cyBurstN??3)-(cy5.cyBurstN??3)],labels:['amber','chongyun'].map(id=>P.constellationsOf(id)[5].text)};
      }finally{S.constellation=old;}
    });
    assert.deepEqual(stats.a5,stats.a6);assert.deepEqual(stats.buff,[2,2]);assert.deepEqual(stats.exp,stats.a6);
    assert.deepEqual(stats.cy,[2,1]);assert(stats.labels.every(s=>s.includes('+100%')));
    await tap('.play');await frame.waitForSelector('.home');await frame.waitForFunction(()=>!document.querySelector('.gust'));
    await tap('.growth-entry');await tap('[data-view=list]');await frame.waitForSelector('.st-list');
    const current=()=>frame.locator('.st-item.sel').getAttribute('data-star');
    const selected=await current();
    const visibleStar=()=>frame.evaluate(()=>{
      const b=document.querySelector('.growth-content').getBoundingClientRect();
      const row=[...document.querySelectorAll('.st-list .st-item:not(.sel)')].find(r=>{const q=r.getBoundingClientRect(),x=q.x+q.width/2,y=q.y+q.height/2;return y>b.top+4&&y<b.bottom-4&&r.contains(document.elementFromPoint(x,y))});
      if(!row)return null;const q=row.getBoundingClientRect();return {key:row.dataset.star,x:q.x+q.width/2,y:q.y+q.height/2};
    });
    let pos=await visibleStar();assert(pos,'visible unselected star');
    const client=await ctx.newCDPSession(page), fire=(type,x,y)=>{
      const [a,b]=outer([x,y]);return client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:a,y:b,id:1}]});
    };
    const offset=()=>frame.locator('.growth-content').evaluate(e=>e.scrollTop);
    await fire('touchStart',pos.x,pos.y);await fire('touchMove',pos.x,pos.y-6);await page.waitForTimeout(60);
    assert((await offset())>=5,'6 px movement must immediately scroll');
    await fire('touchMove',pos.x,pos.y-80);await page.waitForTimeout(480);assert((await offset())>=79);
    assert.equal(await frame.evaluate(()=>G.inspect.isOpen()),false,'drag cancels long press');
    await fire('touchEnd',pos.x,pos.y-80);assert.equal(await current(),selected,'drag must not select');
    // A normal tap immediately after the swipe must still work.
    pos=await visibleStar();assert(pos);await tapAt([pos.x,pos.y]);assert.equal(await current(),pos.key);
    // Tap and hold still opens the inspector, rather than starting a scroll.
    pos=await visibleStar();assert(pos);await fire('touchStart',pos.x,pos.y);
    await frame.waitForFunction(()=>G.inspect.isOpen());await fire('touchEnd',pos.x,pos.y);
    await frame.evaluate(()=>G.inspect.close(true));await frame.waitForFunction(()=>!G.inspect.isOpen());
    // Rotated menus other than talent lists use the same logical drag axis.
    if(portrait){
      await tap('.growth-top [data-back]');await frame.waitForSelector('.home');
      await tap('[data-tab=book]');await frame.waitForSelector('#home-content .tb-in');
      const g=await frame.locator('#home-content').evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height*.7,e.scrollHeight,e.clientHeight]});
      assert(g[2]>g[3]);await fire('touchStart',g[0],g[1]);await fire('touchMove',g[0],g[1]-40);await page.waitForTimeout(60);
      assert((await frame.locator('#home-content').evaluate(e=>e.scrollTop))>=39,'rotated book menu scroll');
      await fire('touchEnd',g[0],g[1]-40);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',portrait?'rotated':'landscape','immediate 6px scroll, drag suppression, tap, hold, C6 exact multipliers');
  }finally{await ctx.close();}
}
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DA_CHROME||undefined});try{await run(b,false);await run(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
