/* node tests/star-map.cjs — independent checks of the actual talent map UI.
   Supports DA_CHROME like playtest.cjs; runs both landscape and rotated-phone modes. */
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const entry = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
async function check(browser, portrait) {
  const W = portrait ? 390 : 844, H = portrait ? 844 : 390;
  const ctx = await browser.newContext({ viewport:{width:W,height:H}, deviceScaleFactor:3, isMobile:true, hasTouch:true, locale:'ja-JP', reducedMotion:'reduce' });
  const errors=[]; await ctx.route(/^https?:/, r=>r.fulfill({contentType:'text/css',body:''}));
  const page=await ctx.newPage(); page.on('pageerror', e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
  try {
    await page.goto(entry);
    const frame = portrait ? await (await page.waitForSelector('#rw iframe')).contentFrame() : page.mainFrame();
    const outer=([x,y])=>portrait?[W-y,x]:[x,y];
    const tapAt=async p=>page.touchscreen.tap(...outer(p));
    const tap=async sel=>tapAt(await frame.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}));
    await frame.waitForSelector('.play'); await frame.evaluate(()=>{G.save.data.mora=5000});
    await tap('.play'); await frame.waitForSelector('.home'); await frame.waitForFunction(()=>!document.querySelector('.gust'));
    await tap('.growth-entry'); await frame.waitForSelector('.growth-screen');
    assert.equal(await frame.locator('.growth-tabs [data-tab=meta]').innerText(),'天賦');
    const svg=frame.locator('.st-map svg');
    const box=()=>svg.evaluate(e=>Array.from(e.getAttribute('viewBox').split(/\s+/),Number));
    const chosen=()=>frame.locator('.st-node.sel').getAttribute('data-node');
    const initial=await chosen();
    const center=await svg.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});
    const [x,y]=center;
    const client=await ctx.newCDPSession(page);
    const fire=(type,points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,a,b])=>{const [ox,oy]=outer([a,b]);return {id,x:ox,y:oy}})});
    const pinch=async (from,to)=>{await fire('touchStart',[[1,x-from,y],[2,x+from,y]]);await fire('touchMove',[[1,x-to,y],[2,x+to,y]]);await fire('touchEnd',[]);};
    await pinch(20,60);
    let zoomed=await box(); assert(zoomed[2]<200 && zoomed[2]>=100, `pinch width ${zoomed[2]}`);
    assert.equal(await chosen(),initial); assert.equal(await frame.evaluate(()=>G.inspect.isOpen()),false);
    const beforePan=await box();
    await fire('touchStart',[[1,x,y]]);await fire('touchMove',[[1,x-35,y+18]]);await fire('touchEnd',[]);
    assert.notDeepEqual(await box(),beforePan);assert.equal(await chosen(),initial);
    // Zoom back out by merging two fingers, then use the UI reset.
    await pinch(60,30);assert((await box())[2]>zoomed[2]);
    await tap('.st-zoom [data-zoom=reset]');assert.deepEqual(await box(),[0,0,400,300]);
    await tap('.st-zoom [data-zoom=in]');assert((await box())[2]<400);
    await tap('.st-zoom [data-zoom=out]');assert.deepEqual(await box(),[0,0,400,300]);
    // Start the pinch on a real star and hold for longer than the inspector threshold.
    const starPoint=await frame.locator('.st-node[data-node=power] .st-core').evaluate(e=>{
      const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
    });
    const [sx,sy]=starPoint;
    await fire('touchStart',[[1,sx,sy]]);
    await fire('touchStart',[[1,sx,sy],[2,sx+25,sy]]);
    await page.waitForTimeout(470);
    assert.equal(await frame.evaluate(()=>G.inspect.isOpen()),false);
    await fire('touchMove',[[1,sx-20,sy],[2,sx+45,sy]]);
    await fire('touchEnd',[]);assert.equal(await chosen(),initial);
    await tap('.st-zoom [data-zoom=reset]');
    // An ordinary tap on a node still selects, and zoom survives purchases.
    const node=frame.locator('.st-node[data-node=power] .st-core');
    await node.waitFor();await tap('.st-node[data-node=power] .st-core');assert.equal(await chosen(),'power');
    await tap('.st-zoom [data-zoom=in]');const purchaseBox=await box();
    await tap('.st-buy');await frame.waitForFunction(()=>G.save.data.metaC.amber.power===1);
    assert.deepEqual(await box(),purchaseBox);
    await tap('.growth-tabs [data-tab=const]');await frame.waitForSelector('.pg-consp');
    await tap('.growth-tabs [data-tab=meta]');await frame.waitForSelector('.st-map');
    assert.equal(await frame.locator('.st-zoom').isVisible(),true);
    await tap('[data-view=list]'); assert.equal(await frame.locator('.st-zoom').isVisible(),false);
    await tap('[data-view=map]'); assert.equal(await frame.locator('.st-zoom').isVisible(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS',portrait?'rotated phone':'landscape phone','pinch, pan, reset, node selection, purchase and view switching');
  } finally {await ctx.close();}
}
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DA_CHROME||undefined});try{await check(b,false);await check(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
