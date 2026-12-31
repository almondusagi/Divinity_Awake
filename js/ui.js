/* ui.js — DOM overlay helpers shared by every screen + default level-up / chest dialogs.
   Layers inside #ui: screens are replaced via G.ui.show(); modals stack via G.ui.modal(). */
'use strict';
G.ui = (function () {
  let root;
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  }
  /* The browser's pan-y recognition can stall in the 90° rotated iframe.
     Scroll those menu panels in logical game coordinates, and give the dense
     talent list the same low-dead-zone scrolling even in native landscape.
     Keep ordinary button taps, long presses, map pinch, sliders and wheel input. */
  function enableTouchScroll() {
    let active = null, glide = 0, suppressed = null, until = 0;
    const cancelGlide = () => { if (glide) cancelAnimationFrame(glide); glide = 0; };
    const usesCustom = node => node && (window.__MONDO_EMBED ||
      (node.classList.contains('growth-content') && node.querySelector('.pg-metap.is-list')));
    function scroller(target) {
      if (!target || target.closest('input,textarea,select,[contenteditable],.st-map,.tabs,.insp-body')) return null;
      let node = target.closest('.scroll');
      while (node) {
        if (usesCustom(node) && node.scrollHeight > node.clientHeight + 1) return node;
        node = node.parentElement?.closest('.scroll');
      }
      return null;
    }
    function free(a) {
      if (a?.node?.hasPointerCapture(a.id)) try { a.node.releasePointerCapture(a.id); } catch (_) { }
    }
    function fling(a) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || G.save.data.settings.reducedFx) return;
      let speed = Math.max(-2.5, Math.min(2.5, a.velocity)), last = performance.now();
      if (last - a.lastT > 100 || Math.abs(speed) < .05) return;
      let target = a.node.scrollTop;
      function tick(t) {
        glide = 0;
        if (!a.node.isConnected || !usesCustom(a.node) || G.inspect?.isOpen()) return;
        const dt = Math.min(33, t - last); last = t;
        target += speed * dt;
        a.node.scrollTop = target;
        if (target < 0 || target > a.node.scrollHeight - a.node.clientHeight) return;
        speed *= Math.exp(-dt / 135);
        if (Math.abs(speed) > .035) glide = requestAnimationFrame(tick);
      }
      glide = requestAnimationFrame(tick);
    }
    root.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      cancelGlide();
      if (active) return; // two fingers belong to the star map, not the scroll list
      suppressed = null; until = 0;
      const node = scroller(e.target);
      if (!node) return;
      const now = performance.now();
      active = { id:e.pointerId, node, startX:e.clientX, startY:e.clientY, lastY:e.clientY,
        startScroll:node.scrollTop, lastT:now, velocity:0, drag:false, held:e.target.closest('.insp-hold') };
    }, true);
    root.addEventListener('pointermove', e => {
      const a = active;
      if (!a || e.pointerId !== a.id || !a.node.isConnected) return;
      const dy = a.startY - e.clientY, dx = a.startX - e.clientX;
      if (!a.drag) {
        if (Math.abs(dy) < 4 || Math.abs(dy) < Math.abs(dx)) return;
        if (G.inspect?.isOpen()) { active = null; return; }
        a.drag = true;
        // Cancel the existing long-press timer immediately, before it can open
        // the inspector or focus an item during the swipe.
        if (a.held) a.held.dispatchEvent(new PointerEvent('pointercancel', { pointerId:a.id, pointerType:'touch' }));
        try { a.node.setPointerCapture(a.id); } catch (_) { }
      }
      const now = performance.now(), dt = Math.max(1, now - a.lastT);
      a.velocity = a.velocity * .35 + ((a.lastY - e.clientY) / dt) * .65;
      a.lastY = e.clientY; a.lastT = now;
      // Apply the whole displacement, including the first few pixels. No
      // smooth-scroll timer or wait for the long-press threshold.
      a.node.scrollTop = a.startScroll + dy;
      e.preventDefault(); e.stopPropagation();
    }, true);
    function end(e) {
      if (e.type === 'pointercancel' && !e.isTrusted) return;
      const a = active;
      if (!a || e.pointerId !== a.id) return;
      active = null; free(a);
      if (!a.drag) return;
      suppressed = a.node; until = performance.now() + 400;
      e.preventDefault(); e.stopPropagation();
      if (e.type === 'pointerup') fling(a);
    }
    root.addEventListener('pointerup', end, true);
    root.addEventListener('pointercancel', end, true);
    root.addEventListener('lostpointercapture', e => {
      if (active && e.pointerId === active.id && e.target === active.node) active = null;
    }, true);
    root.addEventListener('click', e => {
      if (e.detail && suppressed?.contains(e.target) && performance.now() < until) {
        e.preventDefault(); e.stopImmediatePropagation();
      }
    }, true);
    root.addEventListener('contextmenu', e => {
      if ((active?.drag && active.node.contains(e.target)) || (suppressed?.contains(e.target) && performance.now() < until)) {
        e.preventDefault(); e.stopImmediatePropagation();
      }
    }, true);
  }

  const api = {
    el,
    init() { root = document.getElementById('ui'); enableTouchScroll(); },
    get root() { return root; },
    /** replace the base screen layer */
    show(node) { api.clearScreen(); node.classList.add('ui-screen'); root.prepend(node); return node; },
    clearScreen() { root.querySelectorAll('.ui-screen').forEach(n => n.remove()); },
    /** push a modal on top; returns close() */
    modal(node) {
      node.classList.add('ui-modal'); root.append(node);
      return () => { node.classList.add('closing'); setTimeout(() => node.remove(), 180); };
    },
    clearModals() { root.querySelectorAll('.ui-modal').forEach(n => n.remove()); },
    clearAll() { root.innerHTML = ''; },
    /** clickable with sound */
    button(label, cls, onClick, extra) {
      return el('button', Object.assign({ class: 'btn ' + (cls || ''), onclick: e => { G.audio.sfx('ui'); onClick && onClick(e); } }, extra || {}), label);
    },
    /* ---- default dialogs (progression/UI owners may override these functions) ---- */
    levelUp(R, offer, onPick) {
      let close;
      const cards = offer.map(key => {
        const up = G.upgrades[key] || { name: key === '_heal' ? '休息' : 'モラ', desc: () => '' };
        const lv = (R.levels[key] || 0) + 1;
        return el('button', { class: 'card', onclick: () => { G.audio.sfx('ui'); close(); onPick(key); } },
          up.icon ? el('img', { src: 'assets/icon_' + up.icon + '.webp' }) : null,
          el('h3', null, up.name, ' Lv.' + lv), el('p', {html:G.skillPreview.gain(R,key,lv).replace(/\n/g,'<br>')}));
      });
      close = api.modal(el('div', { class: 'screen', style: { background: '#0008' } }, el('h2', null, 'レベルアップ！'), el('div', { class: 'cards' }, cards)));
    },
    chest(R, tier, got, mora, done) {
      let close;
      close = api.modal(el('div', { class: 'screen', style: { background: '#0008' } }, el('h2', null, '宝箱'),
        el('div', { class: 'cards' }, got.map(k => el('div', { class: 'card' }, (G.upgrades[k] || { name: k }).name))),
        mora ? el('p', null, 'モラ +' + mora) : null,
        api.button('OK', '', () => { close(); done(); })));
    },
  };
  return api;
})();
