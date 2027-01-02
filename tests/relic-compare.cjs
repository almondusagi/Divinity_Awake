// Real reveal and equipment actions on a fresh, touch-capable Chromium context.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.DA_CHROME || undefined, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: 'ja-JP', reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.route(/^https?:/, r => r.fulfill({ body: '' }));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForSelector('.play');
    const tap = s => page.locator(s).tap();
    const detail = '.pg-rdet:not(.closing)';
    const flower = page.locator('.pg-rvc').first();
    const state = () => page.evaluate(() => JSON.stringify(G.save.data.relics));
    const back = async () => { await page.keyboard.press('Escape'); await page.waitForSelector(detail, { state: 'detached' }); };
    const act = async () => { await tap(detail + ' .a-eq'); await page.waitForSelector(detail, { state: 'detached' }); };
    await page.evaluate(() => { G.save.data.relics.unopened = 2; G.u.seed(11); });
    await tap('.play'); await tap('[data-tab=relic]');
    const sealed = await state();
    await page.evaluate(() => { window.saveWrite = G.save.write; G.save.write = () => false; });
    await tap('.pg-open');
    assert.deepEqual(JSON.parse(await state()), JSON.parse(sealed));
    await page.evaluate(() => { G.save.write = window.saveWrite; G.u.seed(11); });
    console.log('PASS failed save leaves box sealed and inventory untouched');
    await tap('.pg-open');
    const empty = await state();
    assert.equal(JSON.parse(empty).owned.length, 5);
    const session = await page.context().newCDPSession(page);
    const box = await flower.boundingBox();
    const start = { x:box.x+box.width/2, y:box.y+box.height/2 };
    const touch = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    await touch('touchStart', start);
    await touch('touchMove', { x:start.x + 32, y:start.y });
    await page.waitForTimeout(520); await touch('touchCancel');
    assert.equal(await page.locator(detail).count(), 0);
    await touch('touchStart', start);
    await page.waitForSelector(detail);
    await touch('touchEnd'); await page.waitForTimeout(120);
    assert.match(await page.locator(detail).innerText(), /装備なし/);
    assert.equal(await page.locator(detail + ' .a-salv').count(), 0);
    await back(); assert.equal(await state(), empty);
    await flower.tap(); await act();
    assert.equal(JSON.parse(await state()).equipped.flower, undefined);
    await flower.tap(); await act(); assert.deepEqual(JSON.parse(await state()), JSON.parse(empty));
    await tap('.pg-relic-reveal .pg-close button');
    await page.waitForSelector('.pg-relic-reveal', { state:'detached' });
    console.log('PASS drag/cancel, touch hold, release, Back, empty slot, unequip + re-equip, five items kept');

    // Build a locked, weak flower. The new one must auto-equip while retaining
    // the old reference, including a preset that points to it.
    await page.evaluate(() => {
      const r = G.relics.data();
      const flower = r.owned[0];
      Object.assign(flower, { set:'flame', rarity:4, main:{ k:'hp_flat', v:200 }, subs:[], lock:true });
      G.relics.savePreset('amber', 0); G.u.seed(36);
    });
    await tap('.pg-open');
    const auto = JSON.parse(await state());
    assert.equal(auto.equipped.flower, 6); assert.equal(auto.owned.length, 10);
    await flower.tap();
    assert.match(await page.locator(detail).innerText(), /変更前.*烈火の狩人/s);
    await tap(detail + ' .a-x');
    assert.deepEqual(JSON.parse(await state()), auto);
    await flower.tap(); await act();
    const restored = JSON.parse(await state());
    assert.equal(restored.equipped.flower, 1);
    assert.deepEqual(restored.presets, auto.presets); assert.deepEqual(restored.owned, auto.owned);
    assert.equal(await flower.locator('.pg-new').isVisible(), false);
    await flower.tap();
    await page.evaluate(() => { window.saveWrite = G.save.write; G.save.write = () => false; });
    await tap(detail + ' .a-eq');
    assert.deepEqual(JSON.parse(await state()), restored);
    await page.evaluate(() => { G.save.write = window.saveWrite; });
    await act(); assert.deepEqual(JSON.parse(await state()), auto);
    await tap('.pg-relic-reveal .pg-close button');
    console.log('PASS previous equipment restored, explicit equip, save failure rollback, locks and presets unchanged');

    // Force 4 wind -> 3 wind + 2 flame. Both pieces have the same main stat.
    await page.evaluate(() => {
      const r = G.relics.data();
      Object.values(r.equipped).forEach(id => { const p = r.owned.find(x => x.id === id); p.set = p.slot === 'plume' ? 'flame' : 'wind'; });
      G.save.write();
    });
    const before = await state();
    const stats = () => page.evaluate(() => G.progression.statRows(G.progression.previewStats('amber'),'amber'));
    const a = await stats();
    await tap('.pg-inv [data-relic="1"]');
    const labels = await page.locator(detail).innerText();
    assert.match(labels, /解除.*風跡の騎士・4セット/);
    assert.match(labels, /発動.*烈火の狩人・2セット/);
    assert.match(labels, /同等/);
    const rows = await page.locator(detail + ' .rc-row').evaluateAll(nodes => nodes.map(n =>
      [n.dataset.stat, ...[...n.children].map(x => x.innerText)]));
    assert.equal(await state(), before);
    await act();
    const b = await stats();
    for (const [i, row] of a.entries()) {
      if (row.k === 'relicSets') continue;
      const change = b[i].v - row.v, rendered = rows.find(r => r[0] === row.k);
      if (!change && !rendered) continue;
      const scale = row.text.endsWith('%') ? 100 : 1;
      const read = s => parseFloat(s.replace(/[,×]/g,'').replace('−','-'));
      assert(rendered, row.k);
      assert(Math.abs(read(rendered[2])-row.v*scale) < .00051, row.k);
      assert(Math.abs(read(rendered[4])-b[i].v*scale) < .00051, row.k);
      if (change) assert(Math.abs(read(rendered[5])-change*scale) < .00051, row.k);
      else assert.equal(rendered[5], '同等');
    }
    console.log('PASS comparison vs actual equipped stats, 4pc loss + 2pc gain', rows);
    const final = await state();
    await page.reload(); await page.waitForSelector('.play');
    assert.deepEqual(JSON.parse(await state()), JSON.parse(final));
    assert.deepEqual(errors, []);
    console.log('PASS persisted all items and equipment after reload');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
