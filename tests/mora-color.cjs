'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{const b=await chromium.launch({executablePath:process.env.DA_CHROME||undefined,args:['--no-sandbox']});
try {
for(const [width,height] of [[844,390],[568,320]])for(const amount of [0,1000000]){
const p=await b.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ja-JP'});
const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:/,r=>r.fulfill({contentType:'text/css',body:''}));await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);await p.waitForSelector('.play');await p.evaluate(amount=>{G.save.data.mora=amount;G.save.data.metaV6=true;G.save.data.metaC={};G.save.data.constellation={};G.save.write()},amount);
const expected=amount?'rgb(255, 227, 147)':'rgb(255, 129, 129)';
const color=async l=>l.evaluate(e=>getComputedStyle(e).color);
await p.locator('.play').click();await p.waitForSelector('.growth-entry');await p.waitForFunction(()=>!document.querySelector('.gust'));
assert.equal(await color(p.locator('.guide .gd-go .mora-price')),expected,'home guide');
if(process.env.VISUAL_DIR){fs.mkdirSync(process.env.VISUAL_DIR,{recursive:true});await p.locator('.guide').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(process.env.VISUAL_DIR,width+'-home-'+amount+'.png'),scale:'css'});}
await p.locator('.growth-entry').click();await p.waitForSelector('.growth-screen');await p.locator('[data-view=list]').click();
const state=amount?'can':'open', row=p.locator('.st-item.'+state).first();await row.click();
assert.equal(await color(row.locator('strong')),expected,'talent list cost');
assert.equal(await color(p.locator('.st-buy .mora-price')),expected,'talent detail cost');
assert.equal(await p.locator('.st-buy').getAttribute('aria-disabled'),String(!amount));
if(!amount)assert.equal(await color(p.locator('.st-need b')),expected,'shortfall');
if(process.env.VISUAL_DIR){fs.mkdirSync(process.env.VISUAL_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.VISUAL_DIR,width+'-talent-'+amount+'.png'),scale:'css'});}
await p.locator('[data-tab=const]').click();await p.waitForSelector('.pg-cbuy');
assert.equal(await color(p.locator('.pg-cbuy .mora-price').first()),expected,'constellation cost');
assert.equal(await p.locator('.pg-cbuy').isDisabled(),!amount);
if(process.env.VISUAL_DIR){await p.locator('.pg-cbuy').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(process.env.VISUAL_DIR,width+'-const-'+amount+'.png'),scale:'css'});}
if(!amount){const bal=await p.evaluate(()=>G.save.data.mora);assert.equal(bal,0)}
else {const btn=p.locator('.pg-cbuy');await btn.click();await p.waitForFunction(()=>G.save.data.constellation.amber===1);assert.equal(await p.evaluate(()=>G.save.data.mora),amount-800);}
assert.deepEqual(errors,[]);await p.close();
}
console.log('PASS insufficient red, affordable yellow, talent and constellation controls');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
