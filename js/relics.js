/* relics.js — モンドの遺物 (artifacts) (owner: PROGRESSION).
   Save: G.save.data.relics = { unopened:number, owned:[piece], equipped:{slot:id}, nextId, presets:{charId:[preset]} }
   preset = { name, eq:{slot:id}, at }  — 装備プリセット (UI): saved per character, lives in the save (a data reset clears it).
   Loading one equips the pieces that still exist; pieces that were salvaged are reported and that slot keeps what is on.
   piece = { id, slot:'flower'|'plume'|'sands'|'goblet'|'circlet', set, rarity:4|5, main:{k,v}, subs:[{k,v}], lock }
   API: G.relics.open() -> pieces, G.relics.applyMods(S,R), G.relics.renderPanel(container), G.relics.summary() */
'use strict';
G.relics = (function () {
  const U = G.u;
  const SLOTS = [
    { id: 'flower', name: '生の花', glyph: 'flower', mains: ['hp_flat'] },
    { id: 'plume', name: '死の羽', glyph: 'plume', mains: ['atk_flat'] },
    { id: 'sands', name: '時の砂', glyph: 'sands', mains: ['atk_pct', 'def_pct', 'hp_pct', 'er'] },
    { id: 'goblet', name: '空の杯', glyph: 'goblet', mains: ['atk_pct', 'def_pct', 'hp_pct', 'pyro'] },
    { id: 'circlet', name: '理の冠', glyph: 'circlet', mains: ['atk_pct', 'def_pct', 'hp_pct', 'cr', 'cd'] },
  ];
  /* owner 2026-10-03: メインOPは原神と同様 (no 元素熟知 in this game). Genshin-like drop weights per slot. */
  const MAIN_W = {
    flower: { hp_flat: 1 }, plume: { atk_flat: 1 },
    sands: { atk_pct: 27, def_pct: 27, hp_pct: 27, er: 10 },
    goblet: { atk_pct: 21, def_pct: 21, hp_pct: 21, pyro: 12 },          // pyro = the character's OWN element
    circlet: { atk_pct: 22, def_pct: 22, hp_pct: 22, cr: 10, cd: 10 },
  };
  const SLOT = {}; SLOTS.forEach(s => { SLOT[s.id] = s; });
  // name, pct?, main value (★5), substat roll range (★5), score weight
  const ST = {
    hp_flat: { n: 'HP', main: 400, sub: [25, 40], w: 0.25 },
    atk_flat: { n: '攻撃力', main: 40, sub: [3, 5], w: 0.6 },
    def_flat: { n: '防御力', main: 35, sub: [4, 7], w: 0.3 },              // sub only (old saves: goblet main → def_pct)
    def_pct: { n: '防御力', pct: 1, main: 0.375, sub: [0.051, 0.073], w: 0.3 },
    atk_pct: { n: '攻撃力', pct: 1, main: 0.30, sub: [0.041, 0.058], w: 1 },
    hp_pct: { n: 'HP', pct: 1, main: 0.30, sub: [0.041, 0.058], w: 0.4 },
    er: { n: 'チャージ効率', pct: 1, main: 0.35, sub: [0.045, 0.065], w: 0.5 },
    cr: { n: '会心率', pct: 1, main: 0.20, sub: [0.027, 0.039], w: 1 },
    cd: { n: '会心ダメージ', pct: 1, main: 0.40, sub: [0.054, 0.078], w: 1 },
    pyro: { n: '炎元素ダメージ', pct: 1, main: 0.30, sub: null, w: 0.9, own: true }, // key kept for old saves: = the character's OWN element
    speed: { n: '移動速度', pct: 1, main: 0.12, sub: [0.015, 0.025], w: 0.5 },  // retired (old saves are migrated in data())
  };
  // Genshin substat pool & weights (flat 6, % 4, ER 4, crit 3). 移動速度 is no longer a substat.
  const SUB_W = { hp_flat: 6, atk_flat: 6, def_flat: 6, atk_pct: 4, hp_pct: 4, def_pct: 4, er: 4, cr: 3, cd: 3 };
  const SUBS = Object.keys(SUB_W);
  /** ★4 = ★5 ÷ 2 (main value and substat roll range) — owner 2026-10-03 */
  const RMUL = r => (r === 5 ? 1 : 0.5);
  const mainVal = (k, rarity) => ST[k].main * RMUL(rarity);
  function wpick(w, ex) {
    let tot = 0; for (const k in w) if (!ex || !ex.includes(k)) tot += w[k];
    let x = U.rand(0, tot);
    for (const k in w) { if (ex && ex.includes(k)) continue; x -= w[k]; if (x <= 0) return k; }
    for (const k in w) if (!ex || !ex.includes(k)) return k;
    return null;
  }
  const SETS = {
    wind: { name: '風跡の騎士', c: '#5cf2c8', b2: '攻撃力 +18%', b4: '元素爆発ダメージ +35%' },
    flame: { name: '烈火の狩人', c: '#ff7a3d', b2: '炎元素ダメージ +15%', b4: '爆発範囲 ×1.25・元素反応ダメージ +40%' },
    luck: { name: 'モラ商人の夢', c: '#ffd24a', b2: 'モラ獲得量 +25%', b4: 'レベルアップの選択肢が 4枚 に！' },
  };
  const SET_KEYS = Object.keys(SETS);
  /* the relics follow the character (owner: every character, not just Amber): the goblet's element main stat and
     烈火の狩人 2pc boost the character's OWN element; 4pc bonuses use the generic stats every kit reads. */
  let viewChar = 'amber';
  const elOf = id => ((G.data.characters[id] || {}).element) || 'pyro';
  const elName = id => ((G.EL && G.EL[elOf(id)]) || { name: '炎' }).name;
  function setText(key, which, charId) {
    const id = charId || viewChar;
    if (key === 'flame' && which === 'b2') return elName(id) + '元素ダメージ +15%';
    if (key === 'flame' && which === 'b4') return id === 'amber' ? SETS.flame.b4 : '攻撃範囲 ×1.15・元素反応ダメージ +40%';
    return SETS[key][which];
  }

  function validPiece(p) {
    const stat = v => v && Object.prototype.hasOwnProperty.call(ST, v.k) && Number.isFinite(v.v);
    return p && Object.prototype.hasOwnProperty.call(SLOT, p.slot) &&
      Object.prototype.hasOwnProperty.call(SETS, p.set) && stat(p.main) &&
      Array.isArray(p.subs) && p.subs.every(stat);
  }
  function data() {
    const S = G.save.data;
    if (!S.relics || typeof S.relics !== 'object') S.relics = {};
    const r = S.relics;
    if (typeof r.unopened !== 'number' || !(r.unopened >= 0)) r.unopened = 0;
    if (!Array.isArray(r.owned)) r.owned = [];
    if (!r.equipped || typeof r.equipped !== 'object') r.equipped = {};
    if (!r.owned.every(validPiece)) r.owned = r.owned.filter(validPiece);
    migrate(r);
    for (const s in r.equipped) if (!r.owned.some(p => p.id === r.equipped[s])) delete r.equipped[s];
    if (!r.nextId) r.nextId = r.owned.reduce((m, p) => Math.max(m, p.id | 0), 0) + 1;
    return r;
  }
  const byId = id => data().owned.find(p => p.id === id);
  /** piece icon image (tools/build_relic_icons.py): assets/relic_<set>_<slot>.webp */
  const iconSrc = p => 'assets/relic_' + (SETS[p.set] ? p.set : 'wind') + '_' + p.slot + '.webp';
  const icon = (p, cls) => `<img class="pg-ricon${cls ? ' ' + cls : ''}" src="${iconSrc(p)}" width="96" height="96" alt="" draggable="false">`;
  /* v6 save migration (never deletes owned pieces):
     - main stat not allowed for the slot any more (def_flat goblet, speed sands, …) → nearest valid main at its ★ value
     - 移動速度 / duplicate substats → an unused Genshin substat, same share of its roll range
     - once (flag v6half): ★4 values were ★5×0.78 → now ★5×0.5 */
  const MAIN_MAP = { def_flat: 'def_pct', speed: 'atk_pct', atk_flat: 'atk_pct', hp_flat: 'hp_pct' };
  function migrate(r) {
    const half = !r.v6half;
    for (const p of r.owned) {
      if (p.rarity !== 4 && p.rarity !== 5) p.rarity = p.rarity >= 5 ? 5 : 4;
      const W = MAIN_W[p.slot];
      if (!W[p.main.k]) {
        let k = MAIN_MAP[p.main.k]; if (!W[k]) k = Object.keys(W)[0];
        p.main = { k, v: mainVal(k, p.rarity) };
      } else if (half && p.rarity === 4) p.main.v = mainVal(p.main.k, 4);
      const used = [p.main.k];
      p.subs = p.subs.filter(x => x && ST[x.k] && typeof x.v === 'number');
      for (const x of p.subs) {
        if (half && p.rarity === 4) x.v = round(x.k, x.v / 0.78 * 0.5);
        if (!SUB_W[x.k] || used.includes(x.k)) {
          const nk = SUBS.find(k => !used.includes(k) && !p.subs.some(y => y !== x && y.k === k));
          if (!nk) { x.k = null; continue; }
          x.v = round(nk, x.v / ST[x.k].sub[1] * ST[nk].sub[1]); x.k = nk;
        }
        used.push(x.k);
      }
      p.subs = p.subs.filter(x => x.k).slice(0, 4);
    }
    if (half) r.v6half = 1;
  }

  /* ---------------- generation ---------------- */
  function roll(slotId, rarity) {
    const mul = RMUL(rarity);
    const mk = wpick(MAIN_W[slotId]);
    const piece = { slot: slotId, set: U.pick(SET_KEYS), rarity, main: { k: mk, v: mainVal(mk, rarity) }, subs: [], lock: false };
    const nSub = rarity === 5 ? (U.chance(0.35) ? 4 : 3) : U.randi(1, 3);
    const used = [mk];
    for (let i = 0; i < nSub; i++) { const k = wpick(SUB_W, used); used.push(k); piece.subs.push({ k, v: U.rand(ST[k].sub[0], ST[k].sub[1]) * mul }); }
    // bonus upgrade rolls (as if levelled) — the dopamine part
    const extra = rarity === 5 ? U.randi(2, 4) : U.randi(0, 2);
    for (let i = 0; i < extra; i++) { const s = U.pick(piece.subs); s.v += U.rand(ST[s.k].sub[0], ST[s.k].sub[1]) * mul; }
    for (const s of piece.subs) s.v = round(s.k, s.v);
    return piece;                                   // main.v stays exact (★4 = ★5 ÷ 2, e.g. 防御力 18.75%)
  }
  function round(k, v) { return ST[k].pct ? Math.round(v * 1000) / 1000 : Math.round(v); }
  function score(p) {
    if (!p) return -1;
    let s = (ST[p.main.k].w * p.main.v / (ST[p.main.k].sub ? ST[p.main.k].sub[1] : 0.058)) * 0.5;
    for (const x of p.subs) s += ST[x.k].w * x.v / ST[x.k].sub[1];
    return s + (p.rarity === 5 ? 1 : 0);
  }
  /** open one モンドの遺物: 5 pieces (one per slot), auto-equips improvements. Returns [{piece, equipped, prev}] */
  function open() {
    const r = data(); if (r.unopened <= 0) return null;
    const previous = { ...r.equipped }, next = r.nextId;
    r.nextId = r.owned.reduce((n, item) => Math.max(n, item.id + 1), next);
    r.unopened--;
    const out = [];
    for (const sl of SLOTS) {
      const p = roll(sl.id, U.chance(0.2) ? 5 : 4); p.id = r.nextId++; r.owned.push(p);   // ★5 20% (owner 2026-10-03)
      const prev = byId(r.equipped[sl.id]);
      const better = !prev || score(p) > score(prev);
      if (better) r.equipped[sl.id] = p.id;
      out.push({ piece: p, equipped: better, prev: prev || null });
    }
    if (!G.save.write()) {
      r.unopened++; r.owned.length -= out.length; r.nextId = next; r.equipped = previous;
      G.screens.toast('保存できないため、遺物を未開封のまま残しました。');
      return null;
    }
    return out;
  }

  /* ---------------- 装備プリセット (per character) ---------------- */
  const MAX_PRE = 8;
  const SET_SHORT = { wind: '風跡', flame: '烈火', luck: 'モラ商人' };
  function presetsOf(charId) {
    const r = data();
    if (!r.presets || typeof r.presets !== 'object' || Array.isArray(r.presets)) r.presets = {};
    if (!Array.isArray(r.presets[charId])) r.presets[charId] = [];
    const l = r.presets[charId];
    for (let i = l.length - 1; i >= 0; i--) if (!l[i] || !l[i].eq || typeof l[i].eq !== 'object') l.splice(i, 1);   // in place: callers keep the array
    return l;
  }
  /** per slot: { slot, id, piece, state: 'ok' | 'miss' (salvaged) | 'none' (the preset keeps that slot empty) } */
  function presetSlots(p) {
    return SLOTS.map(sl => {
      const id = p.eq[sl.id]; if (id == null) return { slot: sl.id, state: 'none', piece: null };
      const pc = byId(id); return { slot: sl.id, id, piece: pc || null, state: pc ? 'ok' : 'miss' };
    });
  }
  const presetIsCurrent = p => { const e = data().equipped; return SLOTS.every(sl => (p.eq[sl.id] == null ? null : p.eq[sl.id]) === (e[sl.id] == null ? null : e[sl.id])); };
  function autoPresetName(charId, eq) {
    const n = {}; for (const s in eq) { const pc = byId(eq[s]); if (pc) n[pc.set] = (n[pc.set] || 0) + 1; }
    const ks = Object.keys(n).sort((a, b) => n[b] - n[a]);
    let base = ks.length ? ks.map(k => (SET_SHORT[k] || SETS[k].name) + n[k]).join('・') : 'プリセット';
    const names = presetsOf(charId).map(p => p.name);
    if (!names.includes(base)) return base;
    for (let i = 2; ; i++) if (!names.includes(base + ' (' + i + ')')) return base + ' (' + i + ')';
  }
  function savePreset(charId, idx) {
    const list = presetsOf(charId), eq = Object.assign({}, data().equipped);
    if (idx != null && list[idx]) list[idx] = { name: list[idx].name, eq, at: Date.now() };
    else { if (list.length >= MAX_PRE) return null; list.push({ name: autoPresetName(charId, eq), eq, at: Date.now() }); idx = list.length - 1; }
    G.save.write(); return idx;
  }
  /** equips a preset: returns { equipped:[slot], missing:[slot], cleared:[slot] } */
  function applyPreset(charId, idx) {
    const p = presetsOf(charId)[idx]; if (!p) return null;
    const r = data(), out = { equipped: [], missing: [], cleared: [] };
    for (const sl of SLOTS) {
      const id = p.eq[sl.id];
      if (id == null) { if (r.equipped[sl.id] != null) out.cleared.push(sl.id); delete r.equipped[sl.id]; }
      else if (byId(id)) { r.equipped[sl.id] = id; out.equipped.push(sl.id); }
      else out.missing.push(sl.id);                  // salvaged: keep what is equipped there now
    }
    G.save.write(); return out;
  }
  function renamePreset(charId, idx, name) {
    const p = presetsOf(charId)[idx]; name = String(name || '').trim().slice(0, 20);
    if (!p || !name) return false; p.name = name; G.save.write(); return true;
  }
  function deletePreset(charId, idx) { const l = presetsOf(charId); if (!l[idx]) return false; l.splice(idx, 1); G.save.write(); return true; }

  /* ---------------- stats ---------------- */
  function totals(equipped) {
    const r = data(), t = {}, sets = {};
    for (const sl of SLOTS) {
      const id = (equipped || r.equipped)[sl.id];
      const p = r.owned.find(x => x.id === id && x.slot === sl.id); if (!p) continue;
      t[p.main.k] = (t[p.main.k] || 0) + p.main.v;
      for (const s of p.subs) t[s.k] = (t[s.k] || 0) + s.v;
      sets[p.set] = (sets[p.set] || 0) + 1;
    }
    return { t, sets };
  }
  function applyMods(S, R) {
    const { t, sets } = totals(R?.previewEquipment);
    S.atk = (S.atk + (t.atk_flat || 0)) * (1 + (t.atk_pct || 0));
    S.maxHp = (S.maxHp + (t.hp_flat || 0)) * (1 + (t.hp_pct || 0));
    S.def += t.def_flat || 0;
    S.def *= 1 + (t.def_pct || 0);
    S.recharge += t.er || 0;
    S.critRate += t.cr || 0;
    S.critDmg += t.cd || 0;
    S.speed *= 1 + (t.speed || 0);
    const own = (R && R.char && R.char.element) || 'pyro';
    if (t.pyro) S.elBonus[own] = (S.elBonus[own] || 0) + t.pyro;
    if (sets.wind >= 2) S.atk *= 1.18;
    if (sets.wind >= 4) S.burstBonus = (S.burstBonus || 0) + 0.35; // 元素爆発ダメージ +35% (every kit reads burstBonus)
    if (sets.flame >= 2) S.elBonus[own] = (S.elBonus[own] || 0) + 0.15;
    if (sets.flame >= 4) { if (R && R.charId === 'amber') S.explosionMul *= 1.25; else S.areaMul *= 1.15; S.reactionBonus += 0.4; }
    if (sets.luck >= 2) S.moraMul *= 1.25;
    if (sets.luck >= 4) S.offerCount = 4;
    S.relicSets = sets;
  }
  const fmt = (k, v) => ST[k].pct ? '+' + (Math.round(v * 1000) / 10) + '%' : '+' + Math.round(v);
  const label = (k, v) => (ST[k].own ? elName(viewChar) + '元素ダメージ' : ST[k].n) + ' ' + fmt(k, v);

  function summary() {
    const { t, sets } = totals();
    return { stats: Object.keys(t).map(k => ({ k, name: ST[k].n, text: label(k, t[k]) })), sets: Object.keys(sets).map(s => ({ key: s, name: SETS[s].name, count: sets[s], b2: setText(s, 'b2'), b4: setText(s, 'b4') })) };
  }

  /** shrink all reveal-card text by one shared factor until nothing overflows (same look on every card) */
  function fitReveal(wrap) {
    if (!wrap || !wrap.isConnected || !wrap.offsetHeight) return;
    const over = () => [...wrap.querySelectorAll('.pg-rvbody')].some(b => b.scrollHeight > b.clientHeight + 1)
      || [...wrap.querySelectorAll('.pg-rvname,.pg-rvset,.pg-rvmain,.pg-rvsubs li')].some(n => n.scrollWidth > n.clientWidth + 0.5);
    let k = 1, g = 0; wrap.style.setProperty('--rvk', k);
    while (over() && k > 0.5 && g++ < 30) { k = Math.round((k - 0.03) * 100) / 100; wrap.style.setProperty('--rvk', k); }
    return k;
  }

  /* ---------------- panel ---------------- */
  function renderPanel(container, charId) {
    const UI = G.progressionUI; UI.ensureCss();
    viewChar = (charId && G.data.characters[charId]) ? charId : ((G.save.data.uiSel && G.save.data.uiSel.char) || 'amber');
    const ch = G.data.characters[viewChar] || G.data.characters.amber, elc = ((G.EL && G.EL[ch.element]) || {}).color || '#ff7a3d';
    const glyph = UI.glyph;
    container.innerHTML = '';
    const root = document.createElement('div'); root.className = 'pg-panel pg-relicp'; root.style.position = 'relative';
    container.append(root);
    function pieceTile(p, o) {
      o = o || {};
      const b = document.createElement('button');
      if (!p) { b.disabled = true; b.className = 'pg-rp empty'; b.innerHTML = `<div class="pg-rg">${glyph(SLOT[o.slot].glyph)}</div><div class="pg-rs">${SLOT[o.slot].name}</div><div class="pg-rs" style="color:#fff6">なし</div>`; return b; }
      b.dataset.relic = p.id;
      b.setAttribute('aria-label', [SLOT[p.slot].name, '★' + p.rarity, label(p.main.k, p.main.v), o.eq ? '装備中' : '', p.lock ? 'ロック中' : ''].filter(Boolean).join(' '));
      b.className = 'pg-rp r' + p.rarity;
      b.innerHTML = `${p.lock ? `<span class="pg-rl">${glyph('lock')}</span>` : ''}${o.eq ? '<span class="pg-req">装備</span>' : ''}
        <div class="pg-rg pg-rimg" style="--c:${SETS[p.set].c}">${icon(p)}</div>${UI.stars(p.rarity)}
        <div class="pg-rs">${o.full ? SLOT[p.slot].name : ''}${o.full ? '<br>' : ''}${label(p.main.k, p.main.v)}</div>`;
      b.addEventListener('click', () => detail(p, b));
      if (G.inspect) G.inspect.bindHold(b, () => zoomPiece(p, b));
      return b;
    }
    /* 拡大ビューア: equipped + owned pieces, ←/→ through them */
    function pieceOpts(p) {
      const I = G.inspect, r = data(), eqd = r.equipped[p.slot] === p.id;
      return { html: `<div class="pg-art">${icon(p)}</div>`, title: SLOT[p.slot].name, color: SETS[p.set].c,
        sub: SETS[p.set].name + ' ' + UI.stars(p.rarity), lv: label(p.main.k, p.main.v), lvMax: p.rarity >= 5,
        body: (eqd ? I.sec('', '<b>✔ 装備中</b>' + (p.lock ? '　🔒 ロック' : '')) : p.lock ? I.sec('', '🔒 ロック中') : '')
          + I.sec('サブステータス', p.subs.map(x => label(x.k, x.v)).join('<br>') || 'なし')
          + I.sec(SETS[p.set].name, '2セット: ' + setText(p.set, 'b2') + '<br>4セット: ' + setText(p.set, 'b4') + '<small>' + ch.name + 'のときの効果</small>') };
    }
    function zoomPiece(p, from) {
      const r = data(), eqIds = new Set(Object.values(r.equipped));
      const list = r.owned.slice().sort((a, b) => (eqIds.has(b.id) - eqIds.has(a.id)) || (b.rarity - a.rarity) || (score(b) - score(a)));
      const i = Math.max(0, list.indexOf(p));
      G.inspect.open({ index: i, from, list: list.map(x => () => Object.assign(pieceOpts(x), { from: x === p ? from : null })) });
    }
    function draw() {
      const r = data(), sm = summary();
      const eqIds = new Set(Object.values(r.equipped));
      root.innerHTML = `<div class="pg-ph"><h3>モンドの遺物 <small class="pg-rwho" style="--c:${elc}"><img src="assets/icon_${ch.portrait || ch.id}.webp" alt="">${ch.name}のときの効果</small></h3><span class="pg-purse"><img src="assets/icon_mora.webp" alt="">${U.fmtNum(G.save.data.mora || 0)}</span></div>
        <div class="pg-rtop"><div class="pg-rbox${r.unopened ? ' has' : ''}"><img src="assets/relic_box.webp" alt=""><div><b>未開封 ×${r.unopened}</b><small>ボスをたおすと手に入る</small><br>
        <button class="pg-btn gold pg-open" ${r.unopened ? '' : 'disabled'} style="margin-top:4px">開く！</button></div></div>
        <div class="pg-rsum">${sm.stats.length ? sm.stats.map(s => `<span class="pg-chip">${s.text}</span>`).join('') : '<span class="pg-chip off">まだ装備なし</span>'}
        ${sm.sets.map(s => `<span class="pg-chip set${s.count >= 2 ? '' : ' off'}" style="border-color:${SETS[s.key].c}">${s.name} ${s.count}/4 ${s.count >= 2 ? '・' + s.b2 : ''}${s.count >= 4 ? '・' + s.b4 : ''}</span>`).join('')}</div></div>
        <div class="pg-eq"></div><div class="pg-pre"></div><div class="pg-ph" style="margin-top:4px"><h3 style="font-size:15px">持っている遺物 (${r.owned.length})</h3>
        <button class="pg-btn pg-salv" style="font-size:13px;min-height:32px;padding:3px 12px">★4をまとめて分解</button></div><div class="pg-inv"></div>`;
      const eq = root.querySelector('.pg-eq');
      for (const sl of SLOTS) eq.append(pieceTile(byId(r.equipped[sl.id]), { slot: sl.id, eq: true, full: true }));
      const inv = root.querySelector('.pg-inv');
      const list = r.owned.slice().sort((a, b) => (eqIds.has(b.id) - eqIds.has(a.id)) || (b.rarity - a.rarity) || (score(b) - score(a)));
      if (!list.length) inv.innerHTML = '<div class="pg-empty">遺物はまだありません。遺跡守衛やウェンティをたおそう！</div>';
      for (const p of list) inv.append(pieceTile(p, { eq: eqIds.has(p.id) }));
      drawPresets(root.querySelector('.pg-pre'));
      root.querySelector('.pg-open').addEventListener('click', openAnim);
      if (G.inspect) { const bi = root.querySelector('.pg-rbox img'); G.inspect.bindTap(bi, () => G.inspect.open({ from: bi, img: 'assets/relic_box.webp', title: 'モンドの遺物', sub: '未開封 ×' + r.unopened, color: '#9fe8c8',
        body: G.inspect.sec('', 'ボスをたおすと 手に入る。「開く！」で 中身がわかるよ') + G.inspect.sec('部位', SLOTS.map(x => x.name).join('・')) }), '大きく見る'); }
      const bulk = root.querySelector('.pg-salv');
      bulk.disabled = !r.owned.some(p => p.rarity === 4 && !p.lock && !eqIds.has(p.id));
      bulk.addEventListener('click', () => requestSalvage());
    }
    function requestSalvage(piece, after) {
      const r = data();
      const eligible = p => !p.lock && !Object.values(r.equipped).includes(p.id) && (piece ? p === piece : p.rarity === 4);
      const selected = new Set(r.owned.filter(eligible));
      if (!selected.size) { G.audio.sfx('denied'); return; }
      const name = piece ? '★' + piece.rarity + ' ' + SLOT[piece.slot].name : '未装備・ロックなしの★4';
      const amount = piece && piece.rarity === 5 ? 120 : selected.size * 40;
      G.screens.confirmSalvage(name, selected.size, amount, () => {
        // Operate on exactly the items previewed, never newly acquired ones.
        if (data() !== r || r.owned.filter(p => selected.has(p) && eligible(p)).length !== selected.size) return;
        const before = r.owned, S = G.save.data, coins = S.mora;
        r.owned = before.filter(p => !selected.has(p));
        S.mora += amount;
        if (!G.save.write()) {
          r.owned = before; S.mora = coins;
          G.screens.toast('保存できないため、聖遺物を残しました。');
          return;
        }
        if (after) after();
        G.audio.sfx('mora'); draw(); G.bus.emit('moraChange', S.mora);
        G.screens.toast('聖遺物 ' + selected.size + '個を分解　+' + U.fmtNum(amount) + ' モラ');
        focusTile();
      });
    }
    /* ---- 装備プリセット: tap a card to pick it → 装備する / 上書き保存 / 名前を変える / 削除 ---- */
    let selPre = -1, renPre = -1, pmsg = null;
    const slotNames = ids => ids.map(s => SLOT[s].name).join('・');
    function say(text, bad) { pmsg = { text, bad, t: Date.now() }; }
    function drawPresets(host) {
      if (!host) return;
      const list = presetsOf(viewChar), r = data(), nEq = Object.keys(r.equipped).length;
      if (selPre >= list.length) selPre = -1;
      host.innerHTML = `<div class="pg-pre-h"><h4>装備プリセット<small>${ch.name}用 ${list.length}/${MAX_PRE}</small></h4><span class="sp"></span>
        <button class="pg-btn gold pg-psave" ${list.length >= MAX_PRE || !nEq ? 'disabled' : ''}>＋ 今の装備を保存</button></div><div class="pg-plist"></div><div class="pg-pacts"></div>`;
      const pl = host.querySelector('.pg-plist'), acts = host.querySelector('.pg-pacts');
      if (!list.length) pl.innerHTML = `<div class="pg-pempty">${nEq ? 'いまの装備の組み合わせに 名前をつけて保存できます（' + ch.name + 'ごと）。' : '遺物を装備すると、その組み合わせを保存できます。'}</div>`;
      list.forEach((p, i) => {
        const st = presetSlots(p), miss = st.filter(x => x.state === 'miss').length, cur = presetIsCurrent(p);
        const c = document.createElement('div');
        c.className = 'pg-pc' + (i === selPre ? ' sel' : '') + (cur ? ' cur' : ''); c.dataset.i = i;
        c.setAttribute('role', 'button'); c.tabIndex = 0; c.title = 'タップでえらぶ・長押し / 右クリックで中身を見る';
        const glyphs = st.map(x => x.piece ? `<i class="r${x.piece.rarity} img" style="--c:${SETS[x.piece.set].c}" title="${SLOT[x.slot].name}">${icon(x.piece)}</i>`
          : `<i class="${x.state}" title="${SLOT[x.slot].name}${x.state === 'miss' ? '（見つからない）' : '（なし）'}">${glyph(SLOT[x.slot].glyph)}</i>`).join('');
        c.innerHTML = (i === renPre ? '' : `<div class="pg-pn"></div>`) + `<div class="pg-pg">${glyphs}</div>`
          + `<div class="pg-pm${miss ? ' bad' : ''}">${miss ? '✕ ' + miss + '個 見つからない' : st.filter(x => x.piece).length + '部位' + (cur ? '・いまの装備' : '')}</div>`;
        if (i === renPre) {
          const inp = document.createElement('input'); inp.className = 'pg-pin'; inp.type = 'text'; inp.value = p.name; inp.maxLength = 20;
          inp.setAttribute('enterkeyhint', 'done'); inp.setAttribute('aria-label', 'プリセットの名前');
          let done = false;
          const commit = ok => { if (done) return; done = true; renPre = -1; if (ok && inp.value.trim() && inp.value.trim() !== p.name) { renamePreset(viewChar, i, inp.value); say('名前を「' + p.name + '」に変えた'); } G.audio.sfx('ui'); draw(); };
          inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') { e.preventDefault(); commit(false); } });
          inp.addEventListener('blur', () => setTimeout(() => commit(true), 0));
          ['click', 'pointerdown'].forEach(ev => inp.addEventListener(ev, e => e.stopPropagation()));
          c.prepend(inp);
        } else c.querySelector('.pg-pn').textContent = p.name;
        c.addEventListener('click', () => { if (i === renPre) return; G.audio.sfx('ui'); selPre = selPre === i ? -1 : i; pmsg = null; draw(); });
        c.addEventListener('keydown', e => { if (e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); c.click(); } });
        if (G.inspect) G.inspect.bindHold(c, () => zoomPreset(i, c));
        pl.append(c);
      });
      const btn = (label, cls, fn, dis) => { const b = document.createElement('button'); b.className = 'pg-btn ' + (cls || ''); b.innerHTML = label; if (dis) b.disabled = true; b.addEventListener('click', fn); acts.append(b); return b; };
      const p = list[selPre];
      if (p) {
        btn('装備する', 'gold pa-eq', () => {
          const res = applyPreset(viewChar, selPre); if (!res) return;
          G.audio.sfx(res.equipped.length ? 'relic' : 'denied');
          say(res.missing.length ? '「' + p.name + '」を装備（' + res.equipped.length + '部位）。✕ 見つからない: ' + slotNames(res.missing) + ' — 分解ずみ？ そこは いまの装備のまま'
            : '「' + p.name + '」を装備した！', res.missing.length > 0);
          draw();
        }, presetIsCurrent(p));
        btn('上書き保存', 'pa-over', () => ask('プリセットを上書き', '「' + p.name + '」を いまの装備で上書きします。', '上書きする', () => { savePreset(viewChar, selPre); G.audio.sfx('relic'); say('「' + p.name + '」を いまの装備で上書きした'); draw(); }), !nEq);
        btn('名前変更', 'pa-ren', () => { renPre = selPre; draw(); const n = root.querySelector('.pg-pin'); if (n) { try { n.focus({ preventScroll: true }); n.select(); } catch (e) { } } });
        btn('削除', 'danger pa-del', () => ask('プリセットを削除', '「' + p.name + '」を削除します。遺物そのものは なくなりません。', '削除する', () => { deletePreset(viewChar, selPre); selPre = -1; G.audio.sfx('ui'); say('「' + p.name + '」を削除した'); draw(); }, true));
      } else if (list.length) acts.innerHTML = '<div class="pg-pempty">プリセットをタップして えらぶ（長押しで 中身を見る）</div>';
      if (pmsg && Date.now() - pmsg.t < 6000) { const m = document.createElement('div'); m.className = 'pg-pmsg' + (pmsg.bad ? ' bad' : ''); m.textContent = pmsg.text; host.append(m); }
      host.querySelector('.pg-psave').addEventListener('click', () => {
        const i = savePreset(viewChar); if (i == null) { G.audio.sfx('denied'); return; }
        G.audio.sfx('relic'); selPre = i; say('「' + presetsOf(viewChar)[i].name + '」として保存した（名前は「名前を変える」で変更）'); draw();
      });
    }
    function ask(title, text, okLabel, onOk, danger) {
      const ov = document.createElement('div'); ov.className = 'pg-rdet pg-ask';
      ov.innerHTML = `<div class="pg-rcard${danger ? ' danger' : ''}" role="dialog" aria-modal="true"><h4></h4><p></p><div class="pg-racts"><button class="pg-btn a-no">やめる</button><button class="pg-btn ${danger ? 'danger' : 'gold'} a-ok"></button></div></div>`;
      ov.querySelector('h4').textContent = (danger ? '⚠ ' : '') + title; ov.querySelector('p').textContent = text; ov.querySelector('.a-ok').textContent = okLabel;
      const shut = () => { ov.remove(); removeEventListener('keydown', onKey, true); };
      const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } };
      addEventListener('keydown', onKey, true);
      ov.addEventListener('click', e => { if (e.target === ov) shut(); });
      ov.querySelector('.a-no').addEventListener('click', () => { G.audio.sfx('ui'); shut(); });
      ov.querySelector('.a-ok').addEventListener('click', () => { shut(); onOk(); });
      document.body.append(ov);
      try { ov.querySelector('.a-ok').focus({ preventScroll: true }); } catch (e) { }
    }
    function presetOpts(i) {
      const I = G.inspect, p = presetsOf(viewChar)[i]; if (!p) return { title: '？' };
      const st = presetSlots(p), n = {};
      st.forEach(x => { if (x.piece) n[x.piece.set] = (n[x.piece.set] || 0) + 1; });
      const lines = st.map(x => `<b>${SLOT[x.slot].name}</b>　` + (x.piece ? `<span style="color:${SETS[x.piece.set].c}">${SETS[x.piece.set].name}</span> ${'★'.repeat(x.piece.rarity)}　${label(x.piece.main.k, x.piece.main.v)}`
        : x.state === 'miss' ? '<span style="color:#ff9a8a">✕ 見つからない（分解ずみ）</span>' : '<span style="opacity:.6">（なし）</span>')).join('<br>');
      const sets = Object.keys(n).map(k => `${SETS[k].name} ${n[k]}/4` + (n[k] >= 2 ? '：' + setText(k, 'b2') : '') + (n[k] >= 4 ? '・' + setText(k, 'b4') : '')).join('<br>');
      const first = st.find(x => x.piece);
      return { html: first ? `<div class="pg-art">${icon(first.piece)}</div>` : `<div class="insp-rg" style="color:#9fe8c8">${glyph('flower')}</div>`, color: first ? SETS[first.piece.set].c : '#9fe8c8',
        title: p.name, sub: ch.name + 'の 装備プリセット', lv: presetIsCurrent(p) ? '✔ 装備中' : '',
        body: I.sec('部位', lines) + (sets ? I.sec('セット効果（' + ch.name + '）', sets) : '') };
    }
    function zoomPreset(i, from) {
      const l = presetsOf(viewChar), cards = [...root.querySelectorAll('.pg-pc')];
      G.inspect.open({ index: i, from, list: l.map((_, j) => () => Object.assign(presetOpts(j), { from: cards[j] || null })) });
    }
    function focusTile(id) {
      const tile = Array.from(root.querySelectorAll('.pg-rp[data-relic]')).find(b => b.dataset.relic === String(id));
      const target = tile || root.querySelector('.pg-inv .pg-rp, .pg-open:enabled') || document.querySelector('[data-tab="relic"]');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function showDialog(ov, title) {
      ov.dataset.nav = '';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title);
      const close = G.ui.modal(ov);
      G.screens.nav.focusDefault(ov);
      return () => { if (!ov.inert) { ov.inert = true; close(); } };
    }
    // Compare just this slot, keeping the other four as they are now. This
    // includes character stars, caps and 2/4-piece thresholds, without writing
    // a temporary loadout to the save. The score is only for auto-equip.
    function compare(r, before, piece, wearing) {
      const slot = piece.slot;
      const stats = item => G.progression.previewStats(ch.id, { equipped: { ...r.equipped, [slot]: item?.id } });
      const a = stats(before), b = stats(piece);
      const rows = st => G.progression.statRows(st, ch.id);
      const old = rows(a);
      const keys = { atk_flat:'atk', atk_pct:'atk', hp_flat:'maxHp', hp_pct:'maxHp', def_flat:'def', def_pct:'def',
        er:'recharge', cr:'critRate', cd:'critDmg', pyro:'elBonus' };
      const related = new Set([before, piece].filter(Boolean).flatMap(p => [p.main, ...p.subs].map(x => keys[x.k])));
      const num = v => Number(v.toFixed(3)).toLocaleString('ja-JP');
      const diff = rows(b).map(({ k, name, v, text }, i) => {
        const prev = old[i].v, delta = v - prev, equal = Math.abs(delta) < 1e-8;
        if (k === 'relicSets' || (equal && !related.has(k))) return '';
        const pct = text.endsWith('%'), mul = text.startsWith('×'), unit = pct ? '%' : k === 'offerCount' ? '枚' : '';
        const fmt = val => (mul ? '×' : '') + num(val * (pct ? 100 : 1)) + unit;
        const change = equal ? '同等' : (delta > 0 ? '+' : '−') + num(Math.abs(delta) * (pct ? 100 : 1)) + (pct ? 'pt' : unit);
        return `<div class="rc-row ${equal ? '' : delta > 0 ? 'up' : 'down'}" data-stat="${k}">
          <span>${name}</span><span>${fmt(prev)}</span><span>→</span><strong>${fmt(v)}</strong><b>${change}</b></div>`;
      }).join('');
      const effects = [];
      for (const key of SET_KEYS) {
        const from = a.relicSets[key] || 0, to = b.relicSets[key] || 0;
        for (const n of [2, 4]) {
          if (Math.max(from, to) < n) continue;
          const state = from < n ? '発動' : to < n ? '解除' : '継続';
          effects.push(`<div class="rc-set"><b class="${state === '発動' ? 'up' : state === '解除' ? 'down' : ''}">${state}</b> ${SETS[key].name}・${n}セット　${setText(key, 'b' + n, ch.id)}</div>`);
        }
      }
      const was = before ? `★${before.rarity} ${SETS[before.set].name}　${label(before.main.k, before.main.v)}` : '装備なし';
      return `<div class="rc-compare"><h4>${ch.name}の性能　<small>${wearing ? '変更前 → 装備中' : '現在 → 装備後'}</small></h4>
        <div class="rc-was">${wearing ? '変更前' : '現在'}　${was}</div>${diff}
        ${effects.join('') || '<div class="rc-set">発動中のセット効果なし</div>'}</div>`;
    }
    function detail(p, opener, reveal) {
      const r = data(), cur = byId(r.equipped[p.slot]), eqd = cur === p;
      const restore = reveal && eqd, before = restore ? reveal.prev : cur;
      const comparison = !eqd || restore ? compare(r, before, p, eqd) : '';
      const action = restore ? (before ? '前の装備に戻す' : '装備を外す') : eqd ? '装備中' : '装備する';
      const ov = document.createElement('div'); ov.className = 'pg-rdet';
      ov.innerHTML = `<div class="pg-rcard r${p.rarity} ${comparison ? 'comparing' : ''}"><div class="rc-content scroll"><div class="rc-piece"><div class="pg-rtop2"><div class="pg-rg pg-rimg" style="--c:${SETS[p.set].c}">${icon(p)}</div>
        <div><h4>${SLOT[p.slot].name}</h4>${UI.stars(p.rarity)}<div class="pg-rmain">${label(p.main.k, p.main.v)}</div></div></div>
        <ul>${p.subs.map(s => `<li>${label(s.k, s.v)}</li>`).join('')}</ul>
        <div class="pg-rset"><b style="color:${SETS[p.set].c}">${SETS[p.set].name}</b><br>2セット: ${setText(p.set, 'b2')}<br>4セット: ${setText(p.set, 'b4')}</div>
        </div>${comparison}</div>
        <div class="pg-racts"><button class="pg-btn gold a-eq" ${eqd && !restore ? 'disabled' : ''}>${action}</button>
        ${reveal ? '' : `<button class="pg-btn a-lock">${glyph('lock')} ${p.lock ? 'ロック解除' : 'ロック'}</button>
        <button class="pg-btn a-salv" ${p.lock || eqd ? 'disabled' : ''}>分解 +${p.rarity === 5 ? 120 : 40}</button>`}
        <button class="pg-btn a-x" data-back data-autofocus>${reveal ? '戻る' : 'とじる'}</button></div></div>`;
      const dismiss = showDialog(ov, SLOT[p.slot].name);
      const shut = () => { dismiss(); if (opener.isConnected) opener.focus({ preventScroll: true }); else focusTile(p.id); };
      if (G.inspect) { const rg = ov.querySelector('.pg-rtop2 .pg-rg'); G.inspect.bindTap(rg, () => zoomPiece(p, rg), '大きく見る'); G.inspect.lens(rg, () => zoomPiece(p, rg)); }
      ov.addEventListener('click', e => { if (e.target === ov) shut(); });
      ov.querySelector('.a-x').addEventListener('click', () => { G.audio.sfx('ui'); shut(); });
      ov.querySelector('.a-eq').addEventListener('click', () => {
        const target = restore ? before : p;
        if (ov.inert || !ov.isConnected || data() !== r || cur !== byId(r.equipped[p.slot]) ||
            (target && (target.slot !== p.slot || !r.owned.includes(target)))) return;
        const equip = item => { if (item) r.equipped[p.slot] = item.id; else delete r.equipped[p.slot]; };
        equip(target);
        if (!G.save.write()) {
          equip(cur); G.screens.toast('保存できないため、装備を変更しませんでした。'); return;
        }
        G.audio.sfx('relic'); dismiss(); draw();
        if (reveal) { reveal.refresh(); opener.focus({ preventScroll: true }); }
        else focusTile(p.id);
      });
      if (reveal) return;
      const lock = ov.querySelector('.a-lock'), salvage = ov.querySelector('.a-salv');
      lock.addEventListener('click', () => {
        p.lock = !p.lock; G.save.write(); G.audio.sfx('ui');
        lock.innerHTML = glyph('lock') + (p.lock ? ' ロック解除' : ' ロック');
        salvage.disabled = p.lock || eqd; draw();
      });
      salvage.addEventListener('click', () => requestSalvage(p, dismiss));
    }
    function openAnim() {
      if (!this.isConnected || this.disabled) return;
      const res = open(); if (!res) { G.audio.sfx('denied'); return; }
      draw();
      const best = res.reduce((m, x) => Math.max(m, x.piece.rarity), 4);
      const RC = UI.RC;
      const ov = document.createElement('div'); ov.className = 'pg-ov pg-chest pg-relic-reveal';
      const reduced = G.save.data.settings.reducedFx || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) ov.classList.add('still');
      ov.style.setProperty('--tc', '#9fe8c8'); ov.style.setProperty('--mc', RC[best]);
      ov.innerHTML = `<div class="pg-sky"></div><div class="pg-tier">モンドの遺物</div><button class="pg-skip" data-back data-autofocus>スキップ ▶▶</button>
        <div class="pg-box"><img src="assets/relic_box.webp" alt=""></div><div class="pg-reveal" style="display:none"></div>
        <div class="pg-close"><span>タップ・長押しで比較と装備</span><button class="pg-btn gold" disabled>OK！</button></div>`;
      const dismiss = showDialog(ov, 'モンドの遺物');
      const reveal = ov.querySelector('.pg-reveal'), box = ov.querySelector('.pg-box');
      const timers = [], at = (ms, f) => timers.push(setTimeout(f, ms));
      let finished = false;
      /* owner 2026-10-03: every revealed card has the SAME size, with 4 substat rows always reserved
         (a piece never has more than 4). Text shrinks together (one --rvk for all cards) instead of overflowing. */
      reveal.classList.add('pg-rvwrap');
      const slots = res.map(x => {
        const p = x.piece, s = document.createElement('div'); s.className = 'pg-slot pg-rvslot'; s.style.setProperty('--rc', RC[p.rarity]);
        const subs = [0, 1, 2, 3].map(i => p.subs[i] ? `<li>${label(p.subs[i].k, p.subs[i].v)}</li>` : '<li class="e">―</li>').join('');
        s.innerHTML = `<div class="pg-pillar"></div><button disabled class="pg-card pg-rvc r${p.rarity}" style="--sc:${SETS[p.set].c}">
          <div class="pg-top"><span class="pg-new">装備中</span><div class="pg-art">${icon(p)}</div></div>
          <div class="pg-rvbody">${UI.stars(p.rarity)}<div class="pg-rvname">${SLOT[p.slot].name}</div>
          <div class="pg-rvset">${SETS[p.set].name}</div><div class="pg-rvmain">${label(p.main.k, p.main.v)}</div>
          <ul class="pg-rvsubs">${subs}</ul></div></button>`;
        const card = s.querySelector('.pg-rvc');
        x.refresh = () => { card.querySelector('.pg-new').hidden = data().equipped[p.slot] !== p.id; };
        x.refresh();
        const inspect = () => {
          if (ov.inert || !ov.isConnected || card.disabled || G.screens.nav.root() !== ov) return;
          if (!finished) finish();
          detail(p, card, x);
        };
        card.addEventListener('click', ev => { ev.stopPropagation(); inspect(); });
        G.inspect.bindHold(card, inspect, { mouse: true });
        reveal.append(s); return s;
      });
      const fit = () => fitReveal(reveal);
      requestAnimationFrame(fit); setTimeout(fit, 150);
      const onRs = () => { if (!ov.isConnected) return removeEventListener('resize', onRs); requestAnimationFrame(fit); };
      addEventListener('resize', onRs);
      function finish() {
        if (finished) return; finished = true; timers.forEach(clearTimeout);
        box.remove(); ov.querySelectorAll('.pg-meteor,.pg-bloom,.pg-skip').forEach(n => n.remove());
        reveal.style.display = ''; slots.forEach(s => { s.querySelector('button').disabled = false; if (!s.classList.contains('show')) s.classList.add('instant'); });
        fit();
        ov.querySelector('.pg-close').classList.add('show');
        const ok = ov.querySelector('.pg-close button');
        ok.disabled = false; ok.dataset.back = '';
        if (ov.isConnected) ok.focus({ preventScroll: true });
      }
      ov.addEventListener('click', e => {
        if (ov.inert || G.screens.nav.root() !== ov) return;
        if (!finished) return finish();
        if (!e.target.closest('.pg-close button')) return;
        removeEventListener('resize', onRs);
        dismiss();
        const more = root.querySelector('.pg-open:enabled');
        if (more) more.focus({ preventScroll: true }); else focusTile(res[0].piece.id);
      });
      G.audio.sfx('chestOpen', { tier: 'relic' });
      if (reduced) { finish(); G.audio.sfx('chestReveal', { rarity: best }); return; }
      at(200, () => box.classList.add('shake'));
      at(750, () => { box.classList.add('gone'); const m = document.createElement('div'); m.className = 'pg-meteor'; ov.append(m); G.audio.sfx('star', { rarity: best }); });
      at(1500, () => { ov.querySelectorAll('.pg-meteor').forEach(n => n.remove()); const b = document.createElement('div'); b.className = 'pg-bloom'; ov.append(b); reveal.style.display = ''; fit(); });
      // Reveal rarer pieces last without reordering the five equipment slots.
      const order = res.map((x, i) => i).sort((a, b) => res[a].piece.rarity - res[b].piece.rarity);
      order.forEach((index, i) => at(1700 + i * 420, () => { slots[index].classList.add('show'); slots[index].querySelector('button').disabled = false; G.audio.sfx('chestReveal', { rarity: res[index].piece.rarity }); }));
      at(1700 + res.length * 420 + 200, finish);
    }
    draw();
    return root;
  }

  return { SLOTS, STATS: ST, SETS, data, validPiece, open, roll, score, applyMods, totals, summary, renderPanel, label,
    presetsOf, presetSlots, savePreset, applyPreset, renamePreset, deletePreset, MAX_PRESETS: MAX_PRE, MAIN_W, SUB_W, iconSrc, fitReveal };
})();
