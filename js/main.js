/* main.js — boot, scene switching, main loop (fixed-step simulation + per-frame render). */
'use strict';
(function () {
  G.scene = 'boot';
  G.time = 0;
  G.setScene = function (name) { G.scene = name; document.body.classList.toggle('in-run', name === 'run'); G.bus.emit('scene', name); };
  /** start a run: charId (default amber), stageId (default 'mondstadt'; v5 stages: liyue, inazuma, sumeru) */
  G.startRun = function (charId, stageId) {
    G.audio.init();
    G.ui.clearAll();
    G.game.start(charId, stageId || 'mondstadt');
    G.setScene('run');
    G.audio.bgm('battle');
  };

  let acc = 0, last = 0, fpsT = 0, fpsN = 0; G.fps = 60;
  let frozenRun = null, frozenSize = -1, frozenFx = false, focusLost = false;
  function pauseIfPlaying() {
    if (G.scene === 'run' && G.run && !G.run.over && !G.game.isPaused()) G.bus.emit('requestPause');
  }
  G.bus.on('scene', () => { frozenRun = null; acc = 0; });
  G.bus.on('pauseChange', () => { frozenRun = null; });
  function frame(ts) {
    requestAnimationFrame(frame);
    const elapsed = last ? Math.max(0, (ts - last) / 1000) : 0; last = ts;
    const dt = Math.min(0.1, elapsed);
    G.time += dt;
    fpsT += elapsed; fpsN++; if (fpsT >= 0.5) { G.fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
    if (document.hidden || focusLost) pauseIfPlaying();
    G.input.update();
    const ctx = G.view.ctx;
    if (G.scene === 'run' && G.run) {
      acc += dt; let n = 0;
      while (acc >= G.cfg.step && n < 5) { for (let k = 0; k < (G.debug ? G.debug.speed : 1); k++) G.game.step(G.cfg.step); acc -= G.cfg.step; n++; }
      if (n >= 5) acc = 0;
      G.fx.update(dt);
      // Menus animate in the DOM. Keep polling input and advancing real-time
      // timers, but reuse the painted world until it actually changes.
      const R = G.run, frozen = R.over || R.pauses.has('menu') || R.pauses.has('levelup') || R.pauses.has('chest');
      const reduced = G.save.data.settings.reducedFx;
      if (frozen && !G.fx.cutinActive()) {
        if (frozenRun === R && frozenSize === G.view.resizeId && frozenFx === reduced) return;
        frozenRun = R; frozenSize = G.view.resizeId; frozenFx = reduced;
      } else frozenRun = null;
      // camera follows the player with a little lead in the movement direction
      const p = G.run.player, cam = G.view.cam;
      const lx = p.vx * 0.18, ly = p.vy * 0.18;
      const k = 1 - Math.exp(-8 * dt);
      cam.x += (p.x + lx - cam.x) * k; cam.y += (p.y + ly - cam.y) * k;
      cam.punch *= Math.exp(-10 * dt);
      G.render.drawRun(ctx);
    } else if (G.drawBackdrop) {
      G.drawBackdrop(ctx, dt);
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b2029'; ctx.fillRect(0, 0, G.view.canvas.width, G.view.canvas.height);
    }
  }

  function boot() {
    if (window.__MONDO_WRAP) return; // portrait wrapper hosts the real game in a rotated iframe
    G.save.load();
    G.view.canvas = document.getElementById('game');
    G.view.ctx = G.view.canvas.getContext('2d', { alpha: false });
    G.ui.init();
    G.input.init();
    G.render.resize();
    addEventListener('resize', () => G.render.resize());
    G.bus.on('touchMode', () => G.render.resize());
    // audio must start from a user gesture
    const unlock = () => { G.audio.init(); };
    addEventListener('pointerdown', unlock, { passive: true }); addEventListener('keydown', unlock);
    // pause when the tab/app loses focus
    G.bus.on('blur', () => { focusLost = true; pauseIfPlaying(); });
    addEventListener('focus', () => { focusLost = false; });
    document.addEventListener('visibilitychange', () => {
      last = fpsN = fpsT = 0;
      if (document.hidden) pauseIfPlaying();
    });
    const bar = document.createElement('div'); bar.className = 'boot';
    bar.innerHTML = '<div class="boot-title">ディヴィニティ・アウェイク<small>DIVINITY AWAKE</small></div>' +
      '<div class="boot-bar" role="progressbar" aria-label="冒険の準備"><i></i></div>' +
      '<div class="boot-label" role="status"></div><div class="boot-actions" hidden>' +
      '<button type="button" class="boot-retry">再読み込み</button><button type="button" class="boot-skip">一部の画像なしで続ける</button></div>';
    document.getElementById('ui').append(bar);
    const meter = bar.querySelector('.boot-bar'), fill = meter.firstChild;
    const label = bar.querySelector('.boot-label'), actions = bar.querySelector('.boot-actions');
    const retry = bar.querySelector('.boot-retry'), skip = bar.querySelector('.boot-skip');
    let loading = false;
    async function load() {
      if (loading || !bar.isConnected) return;
      loading = true; actions.hidden = true;
      const failed = await G.assets.load((done, count) => {
        // One final step builds the first set of sprites.
        const pct = Math.floor(100 * done / (count + 1));
        meter.setAttribute('aria-valuenow', pct); fill.style.width = pct + '%';
        label.textContent = done < count ? '画像を読み込み中　' + done + ' / ' + count : '冒険の準備中…';
      });
      loading = false;
      if (!failed.length) { begin(); return; }
      const names = failed.slice(0, 2).map(name => name + '.webp').join('、');
      label.textContent = '画像を ' + failed.length + ' 点読み込めませんでした。assets フォルダーをご確認ください。\n' +
        names + (failed.length > 2 ? '　ほか ' + (failed.length - 2) + ' 点' : '');
      skip.hidden = failed.some(name => name.startsWith('actor_') || name === 'floor');
      actions.hidden = false; retry.focus();
    }
    function begin() {
      if (loading || !bar.isConnected) return;
      actions.hidden = true;
      G.assets.prepare();
      bar.remove();
      G.bus.emit('assetsReady');
      requestAnimationFrame(frame);
      if (false && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
      const q = new URLSearchParams(location.search);
      if (q.has('autostart')) G.startRun(q.get('char') || 'amber', q.get('stage') || 'mondstadt'); else G.screens.title();
    }
    retry.addEventListener('click', load);
    skip.addEventListener('click', begin);
    load();
  }
  window.addEventListener('error', e => { console.error('[game error]', e.message, e.filename, e.lineno); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
