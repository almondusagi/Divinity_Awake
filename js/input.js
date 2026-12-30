/* input.js — keyboard / mouse / touch (landscape virtual stick + buttons) / gamepad.
   Game code reads:  G.input.move {x,y} (length<=1),  G.input.consume('skill'|'burst'|'pause') -> bool
   Touch layer DOM lives in #touch (built here, styled in css/style.css). */
'use strict';
G.input = (function () {
  const keys = new Set();
  const queued = new Set();            // one-shot actions waiting to be consumed
  const move = { x: 0, y: 0 };
  const stick = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0, max: 56 };
  let touchMode = false;
  function playing() { return G.scene === 'run' && G.run && !G.run.over && !G.game.isPaused(); }
  let root, stickBase, stickKnob, stickDir, btnSkill, btnBurst, btnPause;

  const ACTIONS = {
    skill: ['KeyF', 'Space', 'KeyJ', 'ShiftLeft'],
    burst: ['KeyQ', 'KeyK', 'KeyR'],
    pause: ['Escape', 'KeyE', 'KeyP', 'Tab'],
    atkToggle: ['KeyX'],          // owner 2026-09-28: stop / resume the normal attack
  };
  function actionOf(code) { for (const a in ACTIONS) if (ACTIONS[a].includes(code)) return a; return null; }

  function onKey(e, down) {
    if (!down) { keys.delete(e.code); return; }
    if (e.defaultPrevented || !playing() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const a = actionOf(e.code);
    if (!a && !/^(Arrow|Key[WASD])/.test(e.code)) return;
    e.preventDefault();
    if (e.repeat || keys.has(e.code)) return;
    if (a) { queued.add(a); G.bus.emit('action', a); }
    keys.add(e.code);
    setTouchMode(false, 'key');
  }

  function setTouchMode(on, why) {
    const pref = G.save.data.settings.touchControls;
    if (pref === 'on') on = true; else if (pref === 'off') on = false;
    if (on === touchMode) return;
    if (!on) resetStick();
    touchMode = on;
    document.body.classList.toggle('touch', touchMode);
    G.bus.emit('touchMode', touchMode);
  }

  function build() {
    root = document.getElementById('touch');
    root.innerHTML = `
      <div class="t-stick-zone" id="tStickZone"></div>
      <div class="t-stick" id="tStick"><div class="t-base"></div><div class="t-dir" id="tDir"></div><div class="t-knob" id="tKnob"></div></div>
      <button class="t-btn t-skill" id="tSkill" aria-label="元素スキル"><span class="t-cd"></span><img alt="" src="assets/icon_bunny.webp"><em class="t-sec"></em><span class="t-stock"></span><b>スキル</b></button>
      <button class="t-btn t-burst" id="tBurst" aria-label="元素爆発"><span class="t-fire" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span><svg class="t-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/></svg><span class="t-cd"></span><img alt="" src="assets/icon_rain.webp"><em class="t-sec"></em><i class="t-rdy">READY!</i><span class="t-energy"></span><b>爆発</b></button>
      <button class="t-btn t-pause" id="tPause" aria-label="休憩">❚❚</button>
      <button class="t-btn t-hold" id="tHold" aria-label="通常攻撃の停止・再開"><i class="t-hold-ic" aria-hidden="true">⚔</i><b>攻撃ON</b></button>`;
    stickBase = document.getElementById('tStick'); stickKnob = document.getElementById('tKnob'); stickDir = document.getElementById('tDir');
    btnSkill = document.getElementById('tSkill'); btnBurst = document.getElementById('tBurst'); btnPause = document.getElementById('tPause');
    const zone = document.getElementById('tStickZone');

    zone.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !playing()) return;
      if (stick.active && stick.id !== e.pointerId) return;           // a second finger in the zone must not steal the stick
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch (_) { }        // can throw (InvalidPointerId) on some browsers / synthetic events
      stick.active = true; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = 0; stick.y = 0;
      stickBase.style.left = e.clientX + 'px'; stickBase.style.top = e.clientY + 'px';
      stickBase.classList.remove('rel'); stickBase.classList.add('on');
      updateKnob();
    });
    zone.addEventListener('pointermove', e => {
      if (!stick.active || e.pointerId !== stick.id) return;
      let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy);
      if (l > stick.max) { // drag the base along (floating stick feels better on phones)
        const k = (l - stick.max) / l; stick.ox += dx * k; stick.oy += dy * k; dx = e.clientX - stick.ox; dy = e.clientY - stick.oy;
        stickBase.style.left = stick.ox + 'px'; stickBase.style.top = stick.oy + 'px';
      }
      stick.x = dx / stick.max; stick.y = dy / stick.max; updateKnob();
    });
    const end = e => {
      if (e.pointerId !== stick.id) return;
      resetStick();
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);

    const tap = (btn, action, buzz) => btn.addEventListener('pointerdown', e => {
      if (!playing() || e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); queued.add(action); G.bus.emit('action', action);
      btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
      haptic(buzz);
    });
    tap(btnSkill, 'skill', 12); tap(btnBurst, 'burst', 18); tap(btnPause, 'pause', 8);
    const btnHold = document.getElementById('tHold'); tap(btnHold, 'atkToggle', 10);
    G.bus.on('atkToggle', off => { btnHold.classList.toggle('off', !!off); btnHold.querySelector('b').textContent = off ? '攻撃OFF' : '攻撃ON'; });
    G.bus.on('runStart', () => { btnHold.classList.remove('off'); btnHold.querySelector('b').textContent = '攻撃ON'; });
    btnSkill.addEventListener('contextmenu', e => e.preventDefault()); btnBurst.addEventListener('contextmenu', e => e.preventDefault());
  }
  function resetStick() {
    if (!stick.active) return;
    const zone = document.getElementById('tStickZone'), id = stick.id;
    stick.active = false; stick.id = -1; stick.x = stick.y = 0;
    if (zone && zone.hasPointerCapture(id)) zone.releasePointerCapture(id);
    stickBase.classList.remove('on'); stickBase.classList.add('rel'); updateKnob();
  }
  function resetInputs() {
    keys.clear(); queued.clear(); resetStick(); move.x = move.y = 0;
  }
  function updateKnob() {
    const m = stick.max, x = stick.x, y = stick.y;
    stickKnob.style.transform = `translate(${(x * m).toFixed(1)}px, ${(y * m).toFixed(1)}px)`;
    const l = Math.min(1, Math.hypot(x, y));
    if (stickDir) { stickDir.style.opacity = l > 0.15 ? (0.35 + l * 0.65).toFixed(2) : '0'; if (l > 0.15) stickDir.style.transform = `rotate(${Math.atan2(y, x).toFixed(3)}rad)`; }
  }
  /** remaining-cooldown seconds on a touch button ("3.2" / "12"), empty when ready */
  function secText(b, sec) {
    const t = G.u.fmtCooldown(sec);
    const n = b._sec || (b._sec = b.querySelector('.t-sec'));
    if (n && n._t !== t) { n._t = t; n.textContent = t; }
  }
  /** vibration feedback (touch devices only, respects the screen-shake setting as "physical feedback" preference) */
  let lastBuzz = 0;
  function haptic(pattern, minGap) {
    if (!touchMode || !navigator.vibrate) return;
    const s = G.save && G.save.data && G.save.data.settings; if (!s || s.vibrate === false) return;
    const now = performance.now(); if (minGap && now - lastBuzz < minGap) return; lastBuzz = now;
    try { navigator.vibrate(pattern); } catch (_) { }
  }
  G.bus.on('playerHurt', () => { if (G.scene === 'run') haptic(22, 280); });
  G.bus.on('burst', () => haptic([18, 40, 28], 0));
  G.bus.on('levelUp', () => haptic([10, 30, 14], 200));
  G.bus.on('evolution', () => haptic([20, 50, 20, 50, 40], 0));
  G.bus.on('bossWarning', () => haptic([60, 80, 60, 80, 60], 0));
  G.bus.on('bossKilled', () => haptic([30, 40, 80], 0));
  G.bus.on('scene', resetInputs);
  G.bus.on('pauseChange', paused => {
    if (!paused) {
      // A confirmation that just closed a menu must not cast on the next poll.
      const p = gamepad();
      if (p) for (const i in gpMap) gpPrev[i] = !!p.buttons[i]?.pressed;
      return;
    }
    // Holding a movement key through a reward keeps direction. Key-up is
    // still heard by the capture listener, even inside an overlay.
    if (G.run && (G.run.pauses.has('levelup') || G.run.pauses.has('chest'))) {
      queued.clear(); resetStick();
      for (const key of keys) if (actionOf(key)) keys.delete(key);
    } else resetInputs();
  });
  G.bus.on('runStart', resetInputs);
  G.bus.on('runEnd', resetInputs);

  const gpMap = { 0: 'skill', 1: 'burst', 2: 'skill', 3: 'burst', 9: 'pause' };
  let gpPrev = {};
  let padRetry = 0;
  function gamepad() {
    if (!navigator.getGamepads || (padRetry && performance.now() < padRetry)) return null;
    try {
      padRetry = 0;
      for (const p of navigator.getGamepads()) if (p) return p;
    } catch (_) {
      // Some embedded browsers expose the API but disallow it in frames.
      padRetry = performance.now() + 3000;
    }
    return null;
  }
  function pollGamepad() {
    const p = gamepad();
    if (p) {
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const length = Math.hypot(ax, ay), active = playing();
      if (active && length > 0.2) { move.x = ax / Math.max(1, length); move.y = ay / Math.max(1, length); }
      for (const i in gpMap) { const pr = p.buttons[i] && p.buttons[i].pressed; if (active && pr && !gpPrev[i]) queued.add(gpMap[i]); gpPrev[i] = pr; }
      return;
    }
    if (gpPrev[0] || gpPrev[1] || gpPrev[2] || gpPrev[3] || gpPrev[9]) gpPrev = {};
  }

  return {
    move, gamepad, stick,
    get touchMode() { return touchMode; },
    setTouchMode,
    haptic,
    init() {
      build();
      addEventListener('keydown', e => onKey(e, true));
      addEventListener('keyup', e => onKey(e, false), true);
      addEventListener('blur', () => { resetInputs(); G.bus.emit('blur'); });
      addEventListener('resize', resetStick);
      // The portrait wrapper can rotate without resizing the inner viewport.
      addEventListener('orientationchange', resetStick);
      screen.orientation?.addEventListener?.('change', resetStick);
      addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouchMode(true, 'touch'); }, true);
      const canvas = document.getElementById('game');
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      canvas.addEventListener('mousedown', e => {
        if (!playing() || e.sourceCapabilities?.firesTouchEvents) return;
        if (e.button === 0) queued.add('skill'); else if (e.button === 2) queued.add('burst');
      });
      const coarse = matchMedia && matchMedia('(pointer: coarse)').matches;
      setTouchMode(coarse || 'ontouchstart' in window, 'init');
    },
    /** per-frame: compute move vector from keyboard / stick / pad */
    update() {
      let x = 0, y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; }
      if (stick.active) {
        let l = Math.hypot(stick.x, stick.y); const dead = 0.12;
        if (l > dead) { const k = Math.min(1, (l - dead) / (1 - dead)) / l; x = stick.x * k; y = stick.y * k; }
      }
      move.x = x; move.y = y;
      pollGamepad();
    },
    consume(action, cooldown) {
      if (!queued.has(action)) return false;
      // Keep a press just before the end of the cooldown, once. Longer
      // waits go straight to the normal rejection feedback.
      if (cooldown > 0 && cooldown <= 0.14) return false;
      queued.delete(action); return true;
    },
    clear() { queued.clear(); },
    /** update cooldown overlays on touch buttons: frac 0..1 remaining, ready flags */
    setButtons(skillFrac, burstFrac, burstReady, energyFrac, skillSec, burstSec, stock = '') {
      if (!btnSkill) return;
      secText(btnSkill, skillSec); secText(btnBurst, burstSec);
      const stockLabel = btnSkill._stock || (btnSkill._stock = btnSkill.querySelector('.t-stock'));
      if (stockLabel.textContent !== stock) {
        stockLabel.textContent = stock;
        btnSkill.setAttribute('aria-label', stock ? '元素スキル 残り ' + stock : '元素スキル');
      }
      const charge = btnBurst._energy || (btnBurst._energy = btnBurst.querySelector('.t-energy'));
      const pct = burstReady ? '' : Math.floor(energyFrac * 100) + '%';
      if (charge.textContent !== pct) charge.textContent = pct;
      if (burstReady && !btnBurst.classList.contains('ready')) { btnBurst.classList.remove('flare'); void btnBurst.offsetWidth; btnBurst.classList.add('flare'); }
      btnSkill.style.setProperty('--cd', skillFrac.toFixed(3));
      btnBurst.style.setProperty('--cd', burstFrac.toFixed(3));
      btnBurst.style.setProperty('--en', energyFrac.toFixed(3));
      btnSkill.classList.toggle('ready', skillFrac <= 0);
      btnBurst.classList.toggle('ready', !!burstReady);
      btnSkill.setAttribute('aria-disabled', String(skillFrac > 0));
      btnBurst.setAttribute('aria-disabled', String(!burstReady));
    },
  };
})();
