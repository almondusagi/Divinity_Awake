/* ローカルで「node tests/playtest.cjs」を実行。Node.js と playwright が必要。
   Chromium の代わりに手元の Chrome を使う場合は DA_CHROME に実行ファイルを指定。
   各ケースは独立した一時プロファイルを使用。外部のフォントや音源に依存しない。 */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const entry = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const lv = '.pg-lvup:not(.closing)';
const box = '.pg-chest:not(.closing)';

async function runCase(browser, name, test, opts = {}) {
  const { query = '', init, ...context } = opts;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ja-JP', ...context });
  const errors = [];
  try {
    if (init) await ctx.addInitScript(init);
    await ctx.route(/^https?:/, route => route.fulfill({ contentType: 'text/css', body: '' }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(18000);
    page.on('pageerror', e => errors.push(e.stack));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(entry + query, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__MONDO_WRAP || window.G && G.scene &&
      (G.scene !== 'boot' || document.querySelector('.boot-actions:not([hidden])')));
    await test(page);
    assert.deepEqual(errors, []);
    console.log('PASS', name);
  } catch (err) {
    console.error('FAIL', name, errors);
    throw err;
  } finally { await ctx.close(); }
}

async function keyboard(page) {
  const key = k => page.keyboard.press(k);
  const click = selector => page.locator(selector).click();
  await click('.play');
  await page.waitForSelector('.home');
  await click('[data-tab=adv]');
  await key('ArrowRight');
  assert.equal(await page.locator('.home .tab[aria-selected=true]').getAttribute('data-tab'), 'relic');
  await click('.growth-entry');
  assert.equal(await page.locator('.growth-screen .tab[aria-selected=true]').getAttribute('data-tab'), 'meta');
  await key('ArrowRight');
  assert.equal(await page.locator('.growth-screen .tab[aria-selected=true]').getAttribute('data-tab'), 'const');
  await key('ArrowLeft');
  assert.equal(await page.locator('.growth-screen .tab[aria-selected=true]').getAttribute('data-tab'), 'meta');
  await click('[data-view=list]');
  await click('[data-star=crit_rate]');
  await page.waitForSelector('.st-lock');
  assert.equal(await page.locator('.st-buy').count(), 0);
  await key('Escape');
  await page.waitForSelector('.home');
  assert.equal(await page.locator('.home .tab[aria-selected=true]').getAttribute('data-tab'), 'relic');
  await click('[data-tab=adv]');
  assert.equal(await page.evaluate(() => G.stages.isOpen('liyue')), false);
  await click('.sortie .primary');
  await page.waitForFunction(() => G.run?.spawn.opening);
  await page.keyboard.down('d');
  await page.waitForFunction(() => G.run.player.x > 0.6);
  await page.keyboard.up('d');
  await key('f');
  await page.waitForFunction(() => G.run.player.skillCd > 0);
  await page.evaluate(() => { G.debug.spawnStop(true); G.run.enemies.length = 0; G.run.pickups.length = 0; });
  await page.keyboard.down('Escape');
  await page.waitForFunction(() => G.run.pauses.has('menu'));
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  const t = await page.evaluate(() => { G.render.PT = {}; return G.run.time; });
  await page.waitForFunction(t => G.run.realTime > t + 0.2, t);
  assert.deepEqual(await page.evaluate(() => [G.run.time, G.render.PT.frames || 0]), [t, 0]);
  await page.setViewportSize({ width: 1160, height: 680 });
  await page.waitForFunction(() => G.view.w === 1160 && G.render.PT.frames > 0);
  assert.equal(await page.evaluate(() => G.run.time), t);
  await key('Escape');
  await page.waitForFunction(t => G.run.time > t, t);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForFunction(() => G.run.pauses.has('menu'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await key('Escape');
  await page.waitForFunction(() => !G.game.isPaused());

  // Pause the fixed-step clock for an exact press 100 ms before skill recovery.
  await page.evaluate(() => {
    G.debug.speed = 0;
    const p = G.run.player;
    p.skillCd = 0.1; p.burstCd = 0.1; p.energy = 0;
    window.nReady = window.nSkill = 0;
    G.bus.on('skill', () => nSkill++);
    G.bus.on('burstReady', () => nReady++);
    G.player.addEnergy(G.run, G.run.char.energyCost);
  });
  await key('f');
  assert.deepEqual(await page.evaluate(() => {
    for (let i = 0; i < 5; i++) G.game.step(1 / 60);
    const first = [nReady, nSkill, G.u.fmtCooldown(G.run.player.skillCd)];
    for (let i = 0; i < 2; i++) G.game.step(1 / 60);
    return [...first, nReady, nSkill, G.u.fmtCooldown(G.run.player.burstCd)];
  }), [0, 0, '0.1', 1, 1, '']);

  // Earn two levels together. Only an explicit new input can spend the next pick.
  await page.keyboard.down('d');
  await page.evaluate(() => {
    G.u.seed(13);
    G.progression.addXp(G.run, 34);
    G.debug.speed = 1;
  });
  await page.waitForSelector(lv + ' .ready');
  await page.keyboard.up('d');
  assert.match(await page.locator(lv + ' .pg-lvnum').innerText(), /Lv\.1 → Lv\.2/);
  const initial = await page.locator(lv + ' [data-pick]').evaluateAll(cards => cards.map(x => x.dataset.pick));
  assert.deepEqual(initial.sort(), ['amber_arrows', 'amber_normal', 'amber_pierce']);
  await page.keyboard.down('r');
  await page.waitForFunction(() => G.run.rerolls === 1);
  await page.waitForSelector(lv + ' .ready');
  await page.keyboard.down('r');
  await page.keyboard.up('r');
  assert.equal(await page.evaluate(() => G.run.rerolls), 1);
  const choice = await page.locator(lv + ' [data-pick]').first().getAttribute('data-pick');
  await page.keyboard.down('1');
  await page.waitForFunction(() => G.run.offerN === 2);
  await page.waitForSelector(lv + ' .ready');
  await page.keyboard.down('1');
  await page.keyboard.up('1');
  assert.match(await page.locator(lv + ' .pg-lvnum').innerText(), /Lv\.2 → Lv\.3/);
  assert.equal(await page.evaluate(k => G.run.levels[k], choice), 1);
  await key('ArrowRight');
  await key('Enter');
  await page.waitForFunction(() => !G.game.isPaused());
  assert.deepEqual(await page.evaluate(() => [G.run.pendingLevels, G.input.move.x]), [0, 0]);

  await page.evaluate(() => {
    const R = G.run;
    R.time = 96; R.pickups.length = 0; G.u.seed(30);
    window.chests = [];
    G.bus.on('chestOpen', ({ tier }) => chests.push(tier));
    for (const tier of ['common', 'exquisite']) G.loot.add(R, { type: 'chest', tier, x: R.player.x, y: R.player.y });
  });
  for (const n of [1, 2]) {
    await page.waitForFunction(n => chests.length === n, n);
    await page.waitForSelector(box);
    assert.equal(await page.locator(box).count(), 1);
    assert.equal(await page.evaluate(() => G.run.pickups.filter(o => o.type === 'chest').length), 2 - n);
    await key('Enter');
    if (await page.evaluate(() => G.run.lastChest.items.some(g => g.choice))) {
      await page.waitForSelector(box + ' .pg-choice .ready');
      await key('ArrowRight');
      const k = await page.evaluate(() => document.activeElement.dataset.pick);
      await key('Enter');
      await page.waitForSelector(box + ' .pg-close.show');
      assert.equal(await page.evaluate(() => G.run.lastChest.items.find(g => g.chosen).key), k);
    }
    const paid = await page.evaluate(() => G.run.lastChest.mora);
    assert.equal(await page.locator(box + ' .pg-mora span').innerText(), '+' + paid);
    await key('Enter');
  }
  await page.waitForFunction(() => !G.game.isPaused());
  assert.deepEqual(await page.evaluate(() => chests), ['exquisite', 'common']);
  await key('Escape');
  await page.getByText('モラを持って帰還', { exact: true }).click();
  await page.getByText('帰還する', { exact: true }).click();
  await page.waitForSelector('.results.retreat');
  await key('Enter');
  const bank = await page.evaluate(() => G.save.data.mora);
  assert.ok(bank >= 70);
  assert.equal(await page.locator('.res-line.total b').innerText(), bank.toLocaleString('ja-JP'));
  await click('.res-grow');
  await page.waitForSelector('[data-tab=meta][aria-selected=true]');
  await page.locator('[data-view=list]').click();
  await click('[data-star=power]');
  await click('[data-star=power]');
  assert.equal(await page.evaluate(() => G.save.data.mora), bank);
  await click('.st-buy');
  await page.waitForFunction(() => G.save.data.metaC.amber.power === 1);
  await page.reload();
  await page.waitForSelector('.play');
  assert.deepEqual(await page.evaluate(() => [G.save.data.mora, G.save.data.metaC.amber.power,
    G.progression.metaLv('power', 'xingqiu'), G.save.data.stats.runs]), [bank - 40, 1, 0, 1]);
}

async function endings(page) {
  // Only test-owned saves are used. Start with a fractional tie on the best timer.
  assert.deepEqual(await page.evaluate(() => {
    G.debug.spawnStop(true);
    G.debug.speed = 0;
    Object.assign(G.save.data.stats, { bestTime: 56, runs: 1 });
    G.startRun('bad-character', 'bad-stage');
    const R = G.run, p = R.player;
    R.time = 56.5; p.hp = 0;
    G.progression.addXp(R, 10);
    G.loot.add(R, { type: 'chest', tier: 'common', x: p.x, y: p.y });
    G.loot.add(R, { type: 'food', food: 'chicken', x: p.x, y: p.y });
    G.game.step(1 / 60);
    return [R.charId, R.stageId, R.over, R.victory, p.hp, R.pauses.size, R.mora];
  }), ['amber', 'mondstadt', true, false, 0, 0, 0]);
  await page.waitForSelector('.results.defeat');
  assert.equal(await page.locator('.res-stamp,.res-skip,.pg-ov').count(), 0);
  await page.locator('.res-foot .primary').click();
  await page.waitForFunction(() => G.run && !G.run.over);
  const merge = await page.evaluate(() => {
    const R = G.run;
    R.stats.moraMul = 1.32;
    for (let i = 0; i < 180; i++) {
      G.loot.add(R, { type: 'mora', x: 5, y: 5, value: 1 });
      G.loot.add(R, { type: 'energy', x: 5, y: 5, value: 1.5 });
      G.loot.dropXp(R, i % 2 ? 15 : 5, 5, 2);
    }
    G.loot.add(R, { type: 'relic', x: 7, y: 1 });
    G.loot.mergeXp(R);
    const total = type => R.pickups.filter(o => o.type === type).reduce((n, o) => n + o.value, 0);
    for (const o of R.pickups) if (o.type === 'mora') G.loot.collect(R, o);
    return [R.pickups.length, total('xp'), total('energy'), R.mora, R.pickups.some(o => o.type === 'relic')];
  });
  assert.deepEqual(merge, [5, 360, 270, 180, true]);

  // A wide wave of distant drops with three coin denominations. Rounding
  // must still happen per coin, even after multiple compaction passes.
  const wave = await page.evaluate(() => {
    const R = G.run;
    R.mora = 0; R.pickups.length = 0;
    for (let i = 0; i < 720; i++) {
      const angle = i * 2.39996, r = 16 + i % 14, x = r * Math.cos(angle), y = r * Math.sin(angle);
      G.loot.add(R, { type: 'mora', x, y, value: 1 + i % 3 });
      G.loot.add(R, { type: 'energy', x, y, value: 1.5 });
    }
    for (const type of ['chest', 'relic', 'magnet', 'food']) G.loot.add(R, { type, x: 22, y: -18 });
    G.loot.add(R, { type: 'mora', x: 21, y: -18, value: 1, magnet: true });
    G.loot.add(R, { type: 'xp', x: 21, y: -18, value: 100, star: true });
    G.loot.mergeXp(R); G.loot.mergeXp(R);
    let energy = 0;
    const untouched = [];
    for (const o of R.pickups) {
      if (o.magnet || o.star || o.value == null) untouched.push(o.type);
      else if (o.type === 'energy') energy += o.value;
      else if (o.type === 'mora') G.loot.collect(R, o);
    }
    return [R.pickups.length <= 420, energy, R.mora, untouched];
  });
  assert.deepEqual(wave, [true, 1080, 1920, ['chest', 'relic', 'magnet', 'food', 'mora', 'xp']]);

  // A real kill event, with a second chest already underfoot and the boss out of reach.
  const result = await page.evaluate(() => {
    G.startRun('amber', 'mondstadt');
    G.u.seed(57);
    const R = G.run, p = R.player;
    R.time = 612;
    const boss = G.enemies.spawn(R, 'venti', p.x + 14, p.y, { reward: 'luxurious', relic: true });
    G.loot.add(R, { type: 'chest', tier: 'common', x: p.x, y: p.y });
    let paidOnKill = 0, openCount = 0;
    G.bus.on('enemyKilled', ({ enemy }) => { if (enemy === boss) paidOnKill = R.mora - (R.clearMora || 0); });
    G.bus.on('godChestOpen', () => openCount++);
    G.enemies.kill(R, boss);
    G.fx.clear();
    const hurt = G.player.hurt(R, 50000);
    // Let v6 finish the farewell and wait for the player to open the chest.
    const advance = n => { for (let i = 0; i < n && !R.over; i++) { G.game.step(1 / 60); G.fx.update(1 / 60); } };
    advance(525);
    const waiting = !R.over && R.gf.said && R.gf.dropped && !R.gf.chest.opening && !R.pendingLevels;
    G.loot.add(R, { type: 'mora', value: 3, count: 4, x: 50, y: 50 });
    p.x = R.gf.chest.x; p.y = R.gf.chest.y;
    advance(150);
    G.game.end(false, 'retreat');
    const S = G.save.data;
    return {
      waiting, openCount, victory: R.victory, reason: R.endReason, hurt, paused: R.pauses.size,
      noModal: !document.querySelector('.pg-ov'), chest: R.clearMora,
      loot: R.relicsFound, bag: S.relics.unopened, unclaimed: R.pickups.filter(o => o.finalDrop).length,
      coins: Math.round(R.mora - R.clearMora - paidOnKill), banked: S.mora === Math.floor(R.mora),
      clears: S.stats.clears, runs: S.stats.runs, next: G.stages.isOpen('liyue')
    };
  });
  assert.ok(result.chest >= 720 && result.chest <= 980);
  assert.deepEqual(result, {
    waiting: true, openCount: 1, victory: true, reason: 'clear', hurt: 0, paused: 0, noModal: true, chest: result.chest,
    loot: 1, bag: 1, unclaimed: 0, coins: 172, banked: true, clears: 1, runs: 3, next: true
  });
  await page.waitForSelector('.results.victory .res-unlock.on');
  assert.equal(await page.locator('.res-skip').count(), 0);
  assert.equal(await page.evaluate(() => {
    const txt = document.querySelector('.res-line.total b').textContent;
    return txt === G.u.fmtNum(G.save.data.mora);
  }), true);
  await page.reload();
  await page.waitForSelector('.play');
  assert.deepEqual(await page.evaluate(() => [G.save.data.stats.clears, G.save.data.relics.unopened, G.stages.isOpen('liyue')]), [1, 1, true]);
}

async function dendroResults(page) {
  // Trigger the stage reactions through combat. Their delayed hits are
  // recorded under their own sources, independently of the initiating hit.
  const battle = await page.evaluate(() => {
    G.startRun('xingqiu', 'sumeru');
    G.u.seed(849);
    const R = G.run;
    for (const [i, element] of ['pyro', 'electro', 'hydro'].entries()) {
      const e = G.enemies.spawn(R, 'dendroslime', i * 3 - 3, 1, { hpMul: 100 });
      e.spawnT = 0; e.invulnSpawn = false; R.grid.insert(e);
      G.combat.hit(R, e, { flat: 1, element, src: 'xq_normal', gauge: 1 });
    }
    R.time += 1.01;
    G.combat.update(R, 1.01);
    G.game.end(false);
    return { hits: R.reactions, sources: R.damageBySrc, total: R.damageDealt };
  });
  assert.deepEqual(battle.hits, { burning: 1, quicken: 1, bloom: 1 });
  assert.equal(Object.values(battle.sources).reduce((sum, val) => sum + val, 0), battle.total);
  await page.waitForSelector('.results .dmg-row');
  const rows = await page.locator('.dmg-row').evaluateAll(list => Object.fromEntries(list.map(row =>
    [row.querySelector('.dn b').textContent, Number(row.querySelector('.dv').textContent.replaceAll(',', ''))])));
  assert.deepEqual(rows, {
    '燃焼': battle.sources.burning, '激化': battle.sources.quicken, '開花': battle.sources.bloom,
    '古華剣法・流水の舞': battle.sources.xq_normal
  });
}

async function damageNumbers(page) {
  // The readout can combine crits, but every hit must still reach combat,
  // the damage ledger and the hit listeners. Incoming damage always shows.
  const [visible, hidden] = await page.evaluate(() => {
    G.debug.spawnStop(true); G.debug.speed = 0;
    return [true, false].map(enabled => {
      G.save.data.settings.damageNumbers = enabled;
      G.startRun('chongyun', 'inazuma');
      G.u.seed(852); G.fx.clear();
      const R = G.run;
      const e = G.enemies.spawn(R, 'swift', 0, -0.1, { hpMul: 1e4 });
      e.spawnT = 0; e.invulnSpawn = false; R.stats.critRate = 1;
      const hp = e.hp;
      let hits = 0, sum = 0;
      const off = G.bus.on('enemyHit', d => { if (d.enemy === e) hits++; });
      for (let i = 0; i < 6; i++) {
        G.combat.update(R, 1 / 60);
        sum += G.combat.hit(R, e, { flat: 500 + i, src: 'trial', element: 'physical', gauge: 0 });
        G.fx.update(1 / 60);
      }
      off();
      const numbers = G.fx.stats().numbers;
      G.player.hurt(R, 70); G.player.heal(R, 20);
      return { sum, hits, delta: hp - e.hp, total: R.damageDealt, source: R.damageBySrc.trial,
        numbers, withHp: G.fx.stats().numbers };
    });
  });
  const sum = visible.sum;
  assert.ok(sum > 0);
  const expected = { sum, hits: 6, delta: sum, total: sum, source: sum };
  assert.deepEqual(visible, { ...expected, numbers: 1, withHp: 3 });
  assert.deepEqual(hidden, { ...expected, numbers: 0, withHp: 1 });
}

function fakePad() {
  window.pad = { axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
}
async function controller(page) {
  const button = async (i, value) => page.evaluate(async ([i, value]) => {
    pad.buttons[i].pressed = value;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, [i, value]);
  await page.evaluate(() => { G.debug.spawnStop(true); G.startRun('xingqiu'); pad.axes = [1, 1]; });
  await page.waitForFunction(() => G.run.player.x > 0.1);
  assert.ok(Math.abs(await page.evaluate(() => Math.hypot(G.input.move.x, G.input.move.y)) - 1) < 1e-6);
  await page.evaluate(() => { pad.axes = [0, 0]; });
  await button(9, true);
  await page.waitForFunction(() => G.run.pauses.has('menu'));
  await button(9, false);
  await button(0, true);
  await page.waitForFunction(() => !G.game.isPaused());
  await button(0, false);
  assert.equal(await page.evaluate(() => G.run.player.skillCd), 0);
  await page.evaluate(() => G.progression.addXp(G.run, 10));
  await page.waitForSelector(lv + ' .ready');
  await button(15, true);
  await button(15, false);
  const pick = await page.evaluate(() => document.activeElement.dataset.pick);
  assert.equal(pick, await page.locator(lv + ' [data-pick]').nth(1).getAttribute('data-pick'));
  await button(0, true);
  await page.waitForFunction(() => !G.game.isPaused());
  await button(0, false);
  assert.deepEqual(await page.evaluate(k => [G.run.levels[k], G.run.player.skillCd], pick), [1, 0]);
  const time = await page.evaluate(() => {
    Object.defineProperty(navigator, 'getGamepads', { value() { throw new DOMException('disallowed', 'SecurityError'); } });
    return G.run.time;
  });
  await page.waitForFunction(t => G.run.time > t + 0.12, time);
  await page.keyboard.press('f');
  await page.waitForFunction(() => G.run.player.skillCd > 0);
}

async function portrait(page) {
  // Play through the actual rotated iframe. Map the *inner* landscape
  // touch targets back to the portrait screen, including a second finger.
  const iframe = await page.waitForSelector('#rw iframe');
  const frame = await iframe.contentFrame();
  const tap = async selector => {
    const [x, y] = await frame.locator(selector).evaluate(el => {
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
    await page.touchscreen.tap(375 - y, x);
  };
  await frame.waitForSelector('.play');
  await frame.waitForFunction(() => document.activeElement.matches('.play'));
  await tap('.play');
  await frame.waitForSelector('.home');
  await frame.waitForFunction(() => !document.querySelector('.gust'));
  await tap('.sortie .primary');
  await frame.waitForFunction(() => G.run?.time > 0.3);
  assert.ok(await frame.evaluate(() => {
    const canvas = document.getElementById('game-hud');
    return canvas.width === Math.round(G.view.w * Math.min(devicePixelRatio, 2)) &&
      canvas.height === Math.round(G.view.h * Math.min(devicePixelRatio, 2)) &&
      getComputedStyle(canvas).pointerEvents === 'none';
  }));
  const client = await page.context().newCDPSession(page);
  const fire = (type, points) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x: 375 - y, y: x, id }))
  });
  await fire('touchStart', [[109, 242]]);
  await fire('touchMove', [[173, 242]]);
  await frame.waitForFunction(() => G.run.player.x > 0.2 && G.input.move.x > 0.8);
  const skill = await frame.locator('#tSkill').evaluate(el => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
  });
  await fire('touchStart', [[173, 242], skill]);
  await frame.waitForFunction(() => G.run.player.skillCd > 0 && G.input.move.x > 0.8);
  await page.setViewportSize({ width: 812, height: 375 });
  await frame.waitForFunction(() => G.input.move.x === 0 && !document.querySelector('#tStick.on'));
  await fire('touchEnd', []);
  await frame.locator('#tPause').tap();
  await frame.waitForFunction(() => G.run.pauses.has('menu'));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForFunction(() => document.querySelector('#rw iframe').style.transform.includes('rotate'));
  await tap('.g-modal:not(.closing) [data-back]');
  await frame.waitForFunction(() => !G.game.isPaused());
  assert.equal(await frame.evaluate(() => G.input.move.x), 0);
}

async function cancelHold(page) {
  // Count calls without actually deleting anything, even in this isolated profile.
  await page.evaluate(() => { window.resets = 0; G.save.reset = () => { resets++; }; });
  await page.locator('.title-reset button').click();
  const hold = page.locator('.conf-panel .hold');
  await hold.waitFor();
  await hold.dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch', button: 0 });
  await page.keyboard.press('Escape');
  await hold.waitFor({ state: 'detached' });
  await page.waitForTimeout(1150);
  assert.equal(await page.evaluate(() => resets), 0);
  await page.locator('.title-reset button').click();
  await hold.focus();
  await page.keyboard.down('Space');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('Space');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await hold.dispatchEvent('pointerdown', { pointerId: 8, pointerType: 'mouse', button: 2 });
  await page.waitForTimeout(1150);
  assert.equal(await page.evaluate(() => resets), 0);
  await hold.focus();
  await page.keyboard.down('Enter');
  await page.waitForSelector('.reset-yes');
  await page.keyboard.up('Enter');
  assert.equal(await page.evaluate(() => resets), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.g-modal:not([inert]) .reset-yes').count(), 0);
  await page.locator('.title-reset button').click();
  await page.locator('.g-modal:not(.closing) .reset-next').click();
  await page.locator('.g-modal:not(.closing) .reset-yes').click();
  assert.equal(await page.evaluate(() => resets), 1);
}

function interruptImage() {
  // Simulate one missing required sprite without touching the asset files.
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  window.actorReads = 0;
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) {
    if (v === 'assets/actor_amber.webp' && ++actorReads === 1) {
      setTimeout(() => this.dispatchEvent(new Event('error')), 30);
    } else src.set.call(this, v);
  } });
}

async function retry(page) {
  assert.equal(await page.locator('.play').count(), 0);
  assert.equal(await page.locator('.boot-skip').isVisible(), false);
  assert.ok(Number(await page.locator('.boot-bar').getAttribute('aria-valuenow')) < 100);
  assert.match(await page.locator('.boot-label').innerText(), /actor_amber\.webp/);
  await page.locator('.boot-retry').click();
  await page.waitForSelector('.play');
  assert.deepEqual(await page.evaluate(() => [actorReads, !!G.assets.img.actor_amber, !!G.assets.white.amber]), [2, true, true]);
}

async function constellation(page) {
  const getStars = () => page.evaluate(() => [G.progression.constellationLevel(), G.save.data.mora]);
  await page.evaluate(() => { G.save.data.mora = 5000; });
  await page.locator('.play').tap();
  await page.locator('.growth-entry').tap();
  await page.locator('[data-tab=const]').tap();
  await page.locator('.growth-screen .pg-tall [data-i="5"]').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('.pg-cbuy').count(), 0);
  assert.match(await page.locator('.pg-cstate').innerText(), /先に C1/);
  await page.locator('.growth-screen .pg-tall [data-i="0"]').tap();
  assert.deepEqual(await getStars(), [0, 5000]);
  await page.locator('.pg-cbuy').dblclick();
  assert.deepEqual(await getStars(), [1, 4200]);
  // C4 must grant two uses before the very first simulation tick.
  await page.evaluate(() => {
    G.save.data.constellation.amber = 4;
    G.debug.speed = 0; G.debug.spawnStop(true);
    G.startRun('amber', 'mondstadt');
    window.castCount = 0;
    G.bus.on('skill', () => castCount++);
  });
  const stock = s => page.waitForFunction(s => document.querySelector('#tSkill .t-stock').textContent === s, s);
  const steps = n => page.evaluate(n => {
    for (let i = 0; i < n; i++) { G.game.step(1 / 60); G.fx.update(1 / 60); }
  }, n);
  await stock('2/2');
  await page.locator('#tSkill').tap(); await steps(1);
  await stock('1/2');
  await steps(40);
  await page.locator('#tSkill').tap(); await steps(1);
  await stock('0/2');
  // C4 recharges a stock in 16 s (20 s × 0.8). The first use starts the clock.
  await steps(900);
  assert.equal(await page.evaluate(() => G.run.wstate.bunnyCharges), 0);
  await steps(30); await stock('1/2');
  assert.equal(await page.evaluate(() => castCount), 2);
}

async function relics(page) {
  const click = selector => page.locator(selector).click();
  const esc = () => page.keyboard.press('Escape');
  const detail = '.pg-rdet:not(.closing)';
  const confirm = '.g-modal:not(.closing) .salvage-panel';
  const inventory = () => page.evaluate(() => {
    const r = G.save.data.relics;
    return [r.unopened, r.owned.length, Object.keys(r.equipped).length, r.owned.filter(p => p.lock).length, G.save.data.mora, G.scene];
  });
  await page.evaluate(() => { G.save.data.relics.unopened = 1; G.u.seed(11); });
  await click('.play');
  await click('[data-tab=relic]');
  await click('.pg-open');
  await page.waitForSelector('.pg-relic-reveal .pg-close.show');
  assert.equal(await page.locator('.pg-relic-reveal .pg-slot').count(), 5);
  await esc();
  await page.waitForSelector('.pg-relic-reveal', { state: 'detached' });
  assert.deepEqual(await inventory(), [0, 5, 5, 0, 0, 'home']);
  // Add two spare four-stars, one locked four-star, and a five-star.
  await page.evaluate(() => {
    const r = G.relics.data();
    for (let i = 0; i < 4; i++) {
      r.owned.push({ ...G.relics.roll('flower', i === 3 ? 5 : 4), id: r.nextId++, lock: i === 1 });
    }
    G.save.write();
  });
  await click('[data-tab=rec]');
  await click('[data-tab=relic]');
  await click('.pg-salv');
  await page.waitForSelector(confirm + ' [data-back]:focus');
  assert.match(await page.locator(confirm).innerText(), /2個[\s\S]*\+80/);
  await esc();
  await page.waitForSelector('.salvage-panel', { state: 'detached' });
  assert.deepEqual(await inventory(), [0, 9, 5, 1, 0, 'home']);
  await click('.pg-salv');
  await click(confirm + ' .salvage-yes');
  assert.deepEqual(await inventory(), [0, 7, 5, 1, 80, 'home']);
  await click('.pg-inv [data-relic="7"]');
  assert.equal(await page.locator(detail + ' .a-salv').isDisabled(), true);
  await esc();
  await page.waitForSelector('.pg-rdet', { state: 'detached' });
  assert.equal(await page.evaluate(() => G.scene), 'home');
  await click('.pg-inv [data-relic="9"]');
  await click(detail + ' .a-lock');
  assert.equal(await page.locator(detail + ' .a-salv').isDisabled(), true);
  await click(detail + ' .a-lock');
  await page.evaluate(() => {
    window.originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await click(detail + ' .a-salv');
  await click(confirm + ' .salvage-yes');
  assert.deepEqual(await inventory(), [0, 7, 5, 1, 80, 'home']);
  await page.evaluate(() => { Storage.prototype.setItem = originalSet; });
  await click(detail + ' .a-salv');
  await click(confirm + ' .salvage-yes');
  await page.reload();
  await page.waitForSelector('.play');
  assert.deepEqual(await inventory(), [0, 6, 5, 1, 200, 'title']);
}

async function storage(page) {
  // Unreadable data must survive the startup migration and auto-save.
  assert.deepEqual(await page.evaluate(() => [G.save.status, G.save.write(), localStorage.getItem('mondo_survivor_save_v2')]),
    ['unreadable', false, '{"partial":']);
  await page.waitForSelector('.save-warning');
  assert.equal(await page.evaluate(() => [
    { version: 3 }, { meta: null }, { metaC: { amber: { power: 'invalid' } } }, { mora: '340' }, { stats: { bestTime: null } },
    { relics: { unopened: 2, owned: [null] } }, { meta: { power: 'bad' } }
  ].every(entry => {
    const key = 'mondo_survivor_save_v2', raw = JSON.stringify(entry);
    localStorage.setItem(key, raw);
    G.save.load();
    G.unlocks.migrate();
    return G.save.status === 'unreadable' && !G.save.write() && localStorage.getItem(key) === raw;
  })), true);
  await page.evaluate(() => {
    localStorage.setItem('mondo_survivor_save_v2', JSON.stringify({ version: 2, mora: 340, meta: { power: 1 } }));
    G.save.load();
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  assert.deepEqual(await page.evaluate(() => [G.save.write(), G.save.status, G.save.reset(), G.save.data.mora, G.save.data.meta.power]),
    [false, 'unsaved', false, 340, 1]);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.DA_CHROME || undefined });
  try {
    await runCase(browser, '出撃・移動・一時停止・入力予約・連続強化・宝箱・帰還・再読込', keyboard);
    await runCase(browser, '被弾・大量回収・勝利と報酬・進行の保存', endings, { reducedMotion: 'reduce' });
    await runCase(browser, '会心の合計表示・被弾・回復と実ダメージの一致', damageNumbers);
    await runCase(browser, '草元素反応の発生・名前とダメージ内訳', dendroResults, { reducedMotion: 'reduce' });
    await runCase(browser, 'パッドとブラウザの入力切替', controller, { init: fakePad, reducedMotion: 'reduce' });
    await runCase(browser, '縦持ち・複数指・回転・停止と再開', portrait, {
      isMobile: true, hasTouch: true, deviceScaleFactor: 2, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce'
    });
    await runCase(browser, '長押し操作の取り消しと確定', cancelHold, { reducedMotion: 'reduce' });
    await runCase(browser, '画像の読み込み失敗・再試行・開始', retry, { init: interruptImage });
    await runCase(browser, '星の選択・二重購入防止・スキルの消費と回復', constellation, {
      isMobile: true, hasTouch: true, viewport: { width: 812, height: 375 }, reducedMotion: 'reduce'
    });
    await runCase(browser, '聖遺物の開封・装備・ロック・分解の確認と保存失敗', relics, {
      viewport: { width: 568, height: 320 }, reducedMotion: 'reduce'
    });
    await runCase(browser, '読み込みエラーと容量不足時の保護', storage, {
      init: () => localStorage.setItem('mondo_survivor_save_v2', '{"partial":')
    });
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
