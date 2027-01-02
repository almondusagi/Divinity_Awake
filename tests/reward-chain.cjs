// Run with Node + Playwright. Set DA_CHROME for a system browser.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.DA_CHROME || undefined, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ja-JP' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(10000);
    await page.route(/^https?:/, r => r.fulfill({ body: '' }));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForSelector('.play');
    assert.deepEqual(await page.evaluate(() => {
      const u = G.unlocks, s = G.save.data;
      s.settings.reducedFx = true;
      s.chars = { ningguang: true };
      const free = ['amber', 'xingqiu'].every(k => u.charState(k) === 'open' && !u.cost(k));
      s.mora = 10000;
      const locked = !u.buy('chongyun');
      u.setCleared('mondstadt', true);
      s.mora = 9999;
      const short = !u.buy('chongyun');
      s.mora++;
      return [free, locked, short, u.cost('ningguang'), u.cost('chongyun'), u.buy('chongyun'), u.buy('chongyun'), s.mora];
    }), [true, true, true, 10000, 10000, true, false, 0]);
    await page.reload();
    await page.waitForSelector('.play');
    assert(await page.evaluate(() => G.save.data.chars.ningguang && G.save.data.chars.chongyun));
    console.log('PASS free, stage lock, 9999/10000, single purchase, previously unlocked after reload');
    const tap = selector => page.locator(selector).tap();
    await tap('.play'); await tap('[data-tab=adv]'); await tap('.sortie .primary');
    await page.waitForFunction(() => G.run?.spawn.opening);
    const chest = '.pg-chest:not(.closing)', level = '.pg-lvup:not(.closing)';
    const card = chest + ' .pg-choice .ready [data-pick]';
    const close = () => tap(chest + ' .pg-close.show button');
    const step = () => page.evaluate(() => G.game.step(1 / 60));
    await page.evaluate(() => {
      G.debug.speed = 0; G.debug.spawnStop(true);
      const R = G.run, P = G.progression;
      R.time = 245; R.pickups = []; R.enemies = [];
      // Only speed can still level normally. A second slot used to show Lv.5→6.
      window.cap = (launchers = []) => {
        R.levels = {}; R.evolved = {};
        for (const key of launchers) R.levels[key] = 1;
        for (let i = 0; i < 3; i++) for (const k of P.available(R)) R.levels[k] = G.upgrades[k].max;
        for (const k of P.blessingPool(R)) R.levels[k] = 1;
        for (const k of P.evoReady(R)) P.apply(R, k);
        G.player.refreshStats(R);
      };
      cap(); R.levels.speed = 3;
      for (const tier of ['exquisite','common']) G.loot.add(R, { type:'chest', tier, x:R.player.x, y:R.player.y, vz:0 });
      G.u.seed(1); G.game.step(1 / 60);
    });
    assert.equal(await page.locator(card + '[data-pick=speed] .pg-lvl').innerText(), 'Lv.3→4');
    assert.equal(await page.locator(chest).evaluate(n => n.getAnimations({ subtree:true }).length), 0);
    await tap(card + '[data-pick=speed]'); await close(); await step();
    await page.waitForSelector(card);
    assert.deepEqual(await page.evaluate(() => [G.run.lastChest.tier, G.run.levels.speed,
      G.run.lastChest.items.find(x => x.key === 'speed').level]), ['exquisite',5,5]);
    assert.equal(await page.locator(card + '[data-pick=speed]').count(), 0);
    await page.locator(card).first().tap(); await close();
    console.log('PASS real pickups common Lv.3→4 / exquisite automatic Lv.5, no Lv.6 option, reduced FX');
    await page.evaluate(() => {
      cap(); G.u.seed(1);
      const R = G.run, P = G.progression;
      P.openChest(R, 'common'); P.openChest(R, 'exquisite'); P.openLevelUp(R);
    });
    assert.equal(await page.locator('.pg-ov:not(.closing)').count(), 1);
    const first = page.locator(card + '[data-pick^=launcher_]').first();
    const launcher = await first.getAttribute('data-pick');
    await first.tap(); await close();
    await page.waitForSelector(card);
    assert.equal(await page.locator(card + '[data-pick=' + launcher + ']').count(), 0);
    assert(await page.evaluate(k => G.run.levels[k] >= 1, launcher));
    await page.locator(card + '[data-pick^=launcher_]').first().tap(); await close();
    await page.waitForSelector(level + ' .ready');
    assert.equal(await page.evaluate(() => G.launcherRules.owned(G.run).length), 2);
    await page.locator(level + ' [data-pick]').first().tap();
    await page.waitForFunction(() => !G.game.isPaused());
    console.log('PASS queued common / exquisite / level, one picker, no repeated NEW, 2 launcher cap');
    await page.evaluate(() => {
      const R = G.run, P = G.progression;
      cap(['launcher_hydro', 'launcher_pyro']);
      R.levels.speed = 4; R.mora = 0;
      const p = R.player;
      P.addXp(R, p.xpNeed + G.data.xpNeed(p.level + 1) + G.data.xpNeed(p.level + 2));
      P.openChest(R,'common'); P.openChest(R,'exquisite');
      window.payouts = [];
      G.bus.on('chestOpen', () => payouts.push(R.lastChest.mora));
    });
    await page.locator(level + ' [data-pick=speed]').evaluate(n => { n.click(); n.click(); });
    await page.waitForFunction(() => !G.game.isPaused());
    const batch = await page.evaluate(() => [G.run.pendingLevels, G.run.rewards.length, G.run.levels.speed, G.run.mora, payouts]);
    assert.deepEqual(batch.slice(0,3), [0,0,5]);
    assert.equal(batch[4].length, 2);
    assert.equal(batch[3], 60 + batch[4][0] + batch[4][1]);
    assert.equal(await page.locator('.pg-ov:not(.closing)').count(), 0);
    console.log('PASS MAX reached mid-queue, duplicate click, two levels +60 plus two chests', batch);
    const stats = await page.evaluate(() => {
      const R = G.run, P = G.progression, S = G.save.data;
      const check = (ok, msg) => { if (!ok) throw Error(msg); };
      const pairs = ['launcher_hydro','launcher_pyro'];
      G.debug.autopick = true;
      R.time = 29; cap();
      const x = R.mora;
      P.openLevelUp(R); check(R.mora === x + 30, 'currently capped');
      R.time = 30; P.openLevelUp(R);
      check(R.levels.amber_skill === 1, 'skill opens at 30s');
      cap(); R.time = 40; cap();
      check(P.newLaunchers(R).join() === 'launcher_pyro', 'time gates');
      G.u.seed(1); P.openChest(R,'common');
      check(R.lastChest.items.some(x => x.chosen), 'new launcher still offered');
      R.time = 260; cap(pairs);
      delete R.evolved.evo_launcher_pyro; delete R.levels.evo_launcher_pyro;
      P.openChest(R,'common');
      check(R.evolved.evo_launcher_pyro, 'evolution still obtainable');
      cap(pairs); delete R.levels.bless_meteor; R.offerN = 10;
      P.openLevelUp(R); check(R.levels.bless_meteor === 1, 'last blessing still obtainable');
      check(!R.levels.launcher_geo && !R.levels.shield_hp && !R.levels.xq_blades, 'impossible skills absent');
      G.debug.autopick = false;
      const values = [], start = R.mora;
      R.stats.moraMul = 8; G.u.seed(777);
      for (const tier of ['common','exquisite','precious','luxurious']) {
        for (let i = 0; i < 150; i++) {
          P.openChest(R, tier);
          check(!R.pauses.size && R.lastChest.tier === tier && !R.lastChest.items.length, tier);
          values.push(R.lastChest.mora);
        }
      }
      check(values.every(v => Number.isInteger(v) && v >= 10 && v <= 100), 'range');
      check(R.mora === start + values.reduce((a,b) => a+b, 0), 'exact sum');
      R.bossDefeated = true;
      const before = R.mora;
      P.openChest(R,'luxurious');
      check(R.mora - before === R.clearMora && R.clearMora === R.lastChest.mora && R.clearMora <= 100, 'final chest');
      const wallet = S.mora, total = S.stats.totalMora;
      R.relicsFound = 2; G.game.end(true, 'clear'); G.game.end(true, 'clear');
      check(S.mora === wallet + Math.floor(R.mora) && S.stats.totalMora === total + Math.floor(R.mora), 'bank once');
      return [Math.min(...values), Math.max(...values), S.mora, S.relics.unopened];
    });
    assert.deepEqual(stats.slice(0,2), [10,100]);
    await page.reload(); await page.waitForSelector('.play');
    assert.deepEqual(await page.evaluate(() => [G.save.data.mora, G.save.data.relics.unopened]), [stats[2],2]);
    assert.deepEqual(errors, []);
    console.log('PASS time gates, evolutions, blessings, 600 × all tiers incl endpoints, capped launcher/other char, final chest and bank once', stats);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
