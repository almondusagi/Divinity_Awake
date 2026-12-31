/* core.js — global namespace, utilities, event bus, save data, assets, spatial grid.
   Classic script (no modules) so the game runs from file:// by double-click. */
'use strict';
var G = window.G = window.G || {};

G.VERSION = '6.0.0';
G.cfg = {
  step: 1 / 60,            // fixed simulation step
  enemyHpMul: 2,           // global enemy HP multiplier (owner request 2026-09-27: x2)
  enemyDmgMul: 3,          // global enemy attack multiplier (owner request 2026-09-27: x3)
  viewUnits: 17,           // world units visible vertically at zoom 1 (landscape)
  runDuration: 600,        // 10 minutes
  maxEnemies: 320,
  maxParticles: 1800,
  maxNumbers: 90,
  despawnDist: 34,         // enemies further than this from the player get recycled
  spawnRing: [15.5, 19],   // spawn distance band (units)
};

/* ---------------- utilities ---------------- */
G.u = (function () {
  const TAU = Math.PI * 2;
  let seed = (Math.random() * 2 ** 31) | 0;
  function rnd() { // mulberry32 (seedable for tests)
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    TAU,
    seed(s) { seed = s | 0; },
    rnd,
    rand(a, b) { return a + (b - a) * rnd(); },
    randi(a, b) { return Math.floor(a + (b - a + 1) * rnd()); },
    chance(p) { return rnd() < p; },
    pick(arr) { return arr[Math.floor(rnd() * arr.length)]; },
    weighted(list, wKey) { // list of objects with weight property (or [item, w] pairs)
      let tot = 0; for (const it of list) tot += (wKey ? it[wKey] : it[1]);
      let r = rnd() * tot;
      for (const it of list) { r -= (wKey ? it[wKey] : it[1]); if (r <= 0) return wKey ? it : it[0]; }
      return wKey ? list[list.length - 1] : list[list.length - 1][0];
    },
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    invLerp(a, b, v) { return (v - a) / (b - a); },
    approach(v, target, d) { return v < target ? Math.min(target, v + d) : Math.max(target, v - d); },
    dist(ax, ay, bx, by) { const x = ax - bx, y = ay - by; return Math.sqrt(x * x + y * y); },
    dist2(ax, ay, bx, by) { const x = ax - bx, y = ay - by; return x * x + y * y; },
    angle(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); },
    norm(x, y) { const l = Math.sqrt(x * x + y * y) || 1; return { x: x / l, y: y / l }; },
    angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; },
    ease: {
      outCubic: t => 1 - Math.pow(1 - t, 3),
      inCubic: t => t * t * t,
      outQuad: t => 1 - (1 - t) * (1 - t),
      inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
      outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
      outElastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1,
      outExpo: t => t === 1 ? 1 : 1 - Math.pow(2, -10 * t),
    },
    fmtTime(s) { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); },
    fmtNum(n) { return Math.round(n).toLocaleString('ja-JP'); },
    // Never show zero until the action can actually fire.
    fmtCooldown(sec) {
      if (!(sec > 0)) return '';
      return sec >= 10 ? String(Math.ceil(sec)) : (Math.max(1, Math.ceil(sec * 10 - 1e-8)) / 10).toFixed(1);
    },
  };
})();

/* ---------------- event bus ---------------- */
G.bus = (function () {
  const map = new Map();
  return {
    on(evt, fn) { if (!map.has(evt)) map.set(evt, []); map.get(evt).push(fn); return () => this.off(evt, fn); },
    off(evt, fn) { const l = map.get(evt); if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
    emit(evt, data) {
      const l = map.get(evt); if (!l) return;
      for (let i = 0; i < l.length; i++) { try { l[i](data); } catch (e) { console.error('[bus]', evt, e); } }
    },
  };
})();

/* ---------------- element colours (shared by every module) ---------------- */
G.EL = {
  pyro:    { name: '炎', color: '#ff7a3d', light: '#ffc07a', dark: '#b3261e' },
  hydro:   { name: '水', color: '#3fa9ff', light: '#9fd6ff', dark: '#1456b8' },
  cryo:    { name: '氷', color: '#9ff0ff', light: '#e6fdff', dark: '#3fb6d6' },
  electro: { name: '雷', color: '#c77dff', light: '#ecc9ff', dark: '#7a2fd6' },
  anemo:   { name: '風', color: '#5cf2c8', light: '#c2fff0', dark: '#1a9e83' },
  geo:     { name: '岩', color: '#ffd24a', light: '#fff0a8', dark: '#b8860b' },
  dendro:  { name: '草', color: '#8fd13a', light: '#d6f5a0', dark: '#4a8a1c' },
  physical:{ name: '物理', color: '#ffffff', light: '#ffffff', dark: '#9aa0a6' },
};

/* ---------------- save data (localStorage, defensive) ---------------- */
G.save = (function () {
  const KEY = 'mondo_survivor_save_v2';
  const BACKUP_KEY = KEY + '_transfer_previous', TRANSFER_LIMIT = 5 * 1024 * 1024;
  function defaults() {
    return {
      version: 2,
      mora: 0,
      meta: {},            // permanent upgrade levels  { key: level }
      unlocks: {},         // e.g. { amber_skill: true }
      relics: { unopened: 0, owned: [], equipped: {} },
      stats: { runs: 0, clears: 0, kills: 0, bestTime: 0, bestKills: 0, totalMora: 0 },
      cleared: {},         // stage id -> true (final boss beaten; owner: STAGE)
      settings: {
        sfx: true, bgm: true, sfxVolume: 0.15, bgmVolume: 0.15,
        reducedFx: false, screenShake: 1, damageNumbers: true, showFps: false,
        touchControls: 'auto',  // auto | on | off
      },
      tutorialSeen: false,
    };
  }
  let data = defaults(), status = '';
  const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function setStatus(next) {
    if (status !== next) { status = next; G.bus.emit('saveStatus', next); }
  }
  function deepMerge(base, src) {
    for (const k of Object.keys(src)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (record(base[k])) {
        if (!record(src[k])) throw new TypeError('Invalid save section');
        deepMerge(base[k], src[k]);
      } else if (Array.isArray(base[k]) && !Array.isArray(src[k])) throw new TypeError('Invalid save list');
      else base[k] = src[k];
    }
    return base;
  }
  function persist(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch (_) { return false; }
    return true;
  }
  function validateProgress(next) {
    // Only check fields the game consumes. Preserve unknown fields belonging
    // to compatible saves and accept older records with missing sections.
    const count = n => Number.isFinite(n) && n >= 0;
    const badLevels = levels => !record(levels) || Object.keys(levels).some(k =>
      Object.prototype.hasOwnProperty.call(G.data?.meta || {}, k) && !count(levels[k]));
    const invalidLevel = badLevels(next.meta) || (next.metaC !== undefined &&
      (!record(next.metaC) || Object.values(next.metaC).some(badLevels)));
    if (!count(next.mora) || !count(next.relics.unopened) || invalidLevel ||
        ['runs', 'clears', 'kills', 'bestTime', 'bestKills', 'totalMora'].some(k => !count(next.stats[k])) ||
        (G.relics && !next.relics.owned.every(G.relics.validPiece))) {
      throw new TypeError('Invalid progress');
    }
  }
  // A portable backup contains the complete durable game save, not runtime
  // objects, browser credentials or other sites' storage.
  const pack = s => JSON.stringify({ game: 'Divinity Awake', format: 1, exportedAt: new Date().toISOString(), data: s });
  function transferData(text) {
    if (typeof text !== 'string' || text.length > TRANSFER_LIMIT) throw new TypeError('Invalid transfer size');
    const parsed = JSON.parse(text);
    const src = record(parsed) && parsed.game === 'Divinity Awake' && parsed.format === 1 ? parsed.data : null;
    if (!record(src) || src.version !== defaults().version) throw new TypeError('Unsupported transfer');
    // Reject malformed structures before merging, including nested prototype
    // keys, nonfinite numbers and objects that the game would later treat as lists.
    function safe(v, depth = 0) {
      if (depth > 24) throw new TypeError('Nested transfer');
      if (typeof v === 'number' && !Number.isFinite(v)) throw new TypeError('Invalid number');
      if (v && typeof v === 'object') for (const k of Object.keys(v)) {
        if (['__proto__', 'constructor', 'prototype'].includes(k)) throw new TypeError('Invalid key');
        safe(v[k], depth + 1);
      }
    }
    safe(src);
    const base = defaults();
    for (const k of Object.keys(base)) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) throw new TypeError('Incomplete transfer');
    }
    const next = deepMerge(base, src), n = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    const flags = v => record(v) && Object.values(v).every(x => typeof x === 'boolean' || n(x));
    validateProgress(next);
    if (!flags(next.unlocks) || !flags(next.cleared) || typeof next.tutorialSeen !== 'boolean') throw new TypeError('Invalid flags');
    for (const k of ['chars','book','bookNew','codex']) if (next[k] !== undefined && !flags(next[k])) throw new TypeError('Invalid record');
    const levels = v => record(v) && Object.values(v).every(n);
    if (!levels(next.meta) || (next.metaC !== undefined && (!record(next.metaC) || !Object.values(next.metaC).every(levels)))) throw new TypeError('Invalid levels');
    if (next.constellation !== undefined && !(n(next.constellation) || levels(next.constellation))) throw new TypeError('Invalid constellation');
    if (next.stageRec !== undefined && (!record(next.stageRec) || !Object.values(next.stageRec).every(r =>
      record(r) && ['runs','clears','best','kills'].every(k => n(r[k]))))) throw new TypeError('Invalid stage records');
    if (next.uiSel !== undefined && (!record(next.uiSel) ||
      (next.uiSel.char !== undefined && !Object.hasOwn(G.data.characters, next.uiSel.char)) ||
      (next.uiSel.stage !== undefined && !Object.hasOwn(G.data.stages, next.uiSel.stage)))) throw new TypeError('Invalid selection');
    for (const k of ['sfx','bgm','reducedFx','damageNumbers','showFps','vibrate']) {
      if (next.settings[k] !== undefined && typeof next.settings[k] !== 'boolean') throw new TypeError('Invalid setting');
    }
    for (const k of ['sfxVolume','bgmVolume','screenShake']) if (!n(next.settings[k]) || next.settings[k] > 1) throw new TypeError('Invalid setting');
    if (!['auto','on','off'].includes(next.settings.touchControls) ||
      (next.settings.touchSize !== undefined && !['m','l'].includes(next.settings.touchSize))) throw new TypeError('Invalid touch setting');
    const r = next.relics, slots = ['flower','plume','sands','goblet','circlet'];
    const ids = new Set();
    const eq = v => record(v) && Object.entries(v).every(([k,x]) => slots.includes(k) && (x === null || n(x)));
    if (!eq(r.equipped) || (r.nextId !== undefined && !n(r.nextId)) ||
      !r.owned.every(p => n(p.id) && !ids.has(p.id) && (ids.add(p.id), true) &&
        [4,5].includes(p.rarity) && p.subs.length <= 4 && n(p.main.v) && p.subs.every(s => n(s.v))) ||
      (r.presets !== undefined && (!record(r.presets) || !Object.values(r.presets).every(list =>
        Array.isArray(list) && list.length <= 8 && list.every(p => record(p) && typeof p.name === 'string' && p.name.length <= 20 &&
          eq(p.eq) && n(p.at)))))) throw new TypeError('Invalid relics');
    return next;
  }
  function exportTransfer() {
    if (status === 'unreadable') throw new Error('Unreadable save');
    return pack(data);
  }
  function previousTransfer() {
    try { const raw = localStorage.getItem(BACKUP_KEY); if (raw) { transferData(raw); return raw; } }
    catch (_) { /* do not offer an unreadable rollback */ }
    return null;
  }
  function importTransfer(text) {
    // Only title/menu can replace a save; in-flight battles must not be lost.
    if (G.scene !== 'title' || G.run) throw new Error('Import only from title');
    const next = transferData(text);
    // Keep the current progress as a local one-step undo. Failure to make the
    // backup or persist the new save leaves the existing active save untouched.
    const backup = status === 'unreadable' ? localStorage.getItem(KEY) : pack(data);
    if (backup != null) localStorage.setItem(BACKUP_KEY, backup);
    if (!persist(next)) throw new Error('Unable to store transfer');
    data = next; setStatus('');
    return next;
  }
  return {
    get data() { return data; },
    get status() { return status; },
    transferData, exportTransfer, previousTransfer, importTransfer, transferLimit: TRANSFER_LIMIT,
    load() {
      // The migration listener writes at boot. Do not replace an unreadable
      // save with defaults just because the player opened the game.
      try {
        const raw = localStorage.getItem(KEY);
        const src = raw == null ? {} : JSON.parse(raw), next = defaults();
        if (!record(src) || src.version > next.version) throw new TypeError('Unsupported save');
        deepMerge(next, src);
        validateProgress(next);
        const st = next.settings;
        if (!next.vol15) {
          if (st.sfxVolume === 0.8) st.sfxVolume = 0.15;
          if (st.bgmVolume === 0.6) st.bgmVolume = 0.15;
          next.vol15 = true;
        }
        data = next;
        setStatus('');
      } catch (_) { data = defaults(); setStatus('unreadable'); }
      return data;
    },
    write() {
      if (status === 'unreadable') return false;
      const ok = persist(data);
      setStatus(ok ? '' : 'unsaved');
      return ok;
    },
    reset() {
      const next = defaults();
      if (!persist(next)) return false;
      try { localStorage.removeItem(BACKUP_KEY); } catch (_) { }
      data = next; setStatus(''); G.bus.emit('saveReset'); return data;
    },
    defaults,
  };
})();

/* ---------------- assets ---------------- */
G.assets = (function () {
  const img = {};
  const white = {};        // white silhouettes of actor atlases for hit flashes
  const tinted = {};       // tinted variants  key: name|filter
  const actors = {         // atlas layout: rows = down,left,right,up ; cols = idle2, walk2, attack2, (skill2)
    amber: { cols: 8, cell: 160 }, archer: { cols: 6, cell: 160 }, brute: { cols: 6, cell: 160 },
    hilichurl: { cols: 6, cell: 160 }, ruin: { cols: 6, cell: 160 }, shaman: { cols: 6, cell: 160 },
    slime: { cols: 6, cell: 160 }, venti: { cols: 6, cell: 160 },
    // owner-supplied 4-direction sheets (tools/build_pack.py)
    xingqiu: { cols: 8, cell: 160 }, ningguang: { cols: 8, cell: 160 }, chongyun: { cols: 8, cell: 160 },
    // stage bosses (v5 stages, tools/build_stages.py): idle2, walk2, attack2
    zhongli: { cols: 6, cell: 160 }, raiden: { cols: 6, cell: 160 }, nahida: { cols: 6, cell: 160 },
    // stage 2-4 grunts & mid-bosses (owner pack, tools/build_stages.py)
    liyue_spearman: { cols: 6, cell: 160 }, inazuma_ronin: { cols: 6, cell: 160 }, sumeru_mercenary: { cols: 6, cell: 160 },
    rock_drake: { cols: 6, cell: 160 }, storm_sentinel: { cols: 6, cell: 160 }, mushroom_beast: { cols: 6, cell: 160 },
  };
  const list = [];
  const regional = new Set(['liyue_spearman', 'inazuma_ronin', 'sumeru_mercenary', 'rock_drake', 'storm_sentinel', 'mushroom_beast']);
  for (const a in actors) if (!regional.has(a)) list.push(['actor_' + a, 'assets/actor_' + a + '.webp']);
  ['amber', 'amber_arrow', 'archer', 'bomb', 'bottle', 'brute', 'bunny', 'chest', 'chicken', 'chongyun', 'crystal', 'feast',
    'hilichurl', 'lightning', 'mora', 'ningguang', 'rain', 'relic', 'rock', 'ruin', 'shaman', 'slime', 'snow', 'venti', 'wind',
    'xingqiu', 'feather', 'vfx_auras', 'vfx_status', 'enemy_aura', 'vfx_embers', 'vfx_water', 'vfx_wind', 'seedpod']
    .forEach(n => list.push(['icon_' + n, 'assets/icon_' + n + '.webp']));
  list.push(['fx_explosion', 'assets/fx_explosion.webp'], ['cutin_amber', 'assets/cutin_amber.webp'],
    ['cutin_xingqiu', 'assets/cutin_xingqiu.webp'], ['cutin_ningguang', 'assets/cutin_ningguang.webp'], ['cutin_chongyun', 'assets/cutin_chongyun.webp'],
    ['skillfx_xingqiu', 'assets/skillfx_xingqiu.webp'], ['skillfx_ningguang', 'assets/skillfx_ningguang.webp'], ['skillfx_chongyun', 'assets/skillfx_chongyun.webp'],
    ['paimon_flight', 'assets/paimon_flight.webp'],
    ['title_bg', 'assets/title_bg.webp'], ['floor', 'assets/floor.webp']);
  // ability icons (owner: ICON, tools/draw_ability_icons.py): icon_ab_<upgrade key>.webp — HUD owned-skill slots draw these
  ['ab_amber_arrows', 'ab_amber_burst', 'ab_amber_normal', 'ab_amber_pierce', 'ab_amber_skill', 'ab_attack', 'ab_bless_dandelion', 'ab_bless_favonius', 'ab_bless_firework', 'ab_bless_meteor', 'ab_bless_mora', 'ab_bless_scout', 'ab_crit_damage', 'ab_crit_rate', 'ab_cy_arc', 'ab_cy_burst', 'ab_cy_combo', 'ab_cy_power', 'ab_cy_skill', 'ab_defense', 'ab_evo_amber_burst', 'ab_evo_amber_normal', 'ab_evo_amber_skill', 'ab_evo_cy_normal', 'ab_evo_launcher_anemo', 'ab_evo_launcher_cryo', 'ab_evo_launcher_dendro', 'ab_evo_launcher_electro', 'ab_evo_launcher_geo', 'ab_evo_launcher_hydro', 'ab_evo_launcher_pyro', 'ab_evo_ng_normal', 'ab_evo_xq_normal', 'ab_explosion_radius', 'ab_harvest', 'ab_haste', 'ab_hp', 'ab_ng_burst', 'ab_ng_gems', 'ab_ng_power', 'ab_ng_skill', 'ab_recharge', 'ab_shield_damage', 'ab_shield_hp', 'ab_shield_range', 'ab_speed', 'ab_xq_blades', 'ab_xq_burst', 'ab_xq_power', 'ab_xq_skill', 'ab_xq_spin'].forEach(n => list.push(['icon_' + n, 'assets/icon_' + n + '.webp']));
  // relic piece icons (owner: RELIC, tools/build_relic_icons.py): relic_<set>_<slot>.webp + relic_box.webp
  ['wind', 'flame', 'luck'].forEach(s => ['flower', 'plume', 'sands', 'goblet', 'circlet'].forEach(n => list.push(['relic_' + s + '_' + n, 'assets/relic_' + s + '_' + n + '.webp'])));
  list.push(['relic_box', 'assets/relic_box.webp']);
  // v5 stages (owner: STAGE): boss icons, stage floors, stage landscapes (UI stage select / intro)
  ['zhongli', 'raiden', 'nahida'].forEach(n => list.push(['icon_' + n, 'assets/icon_' + n + '.webp']));
  ['liyue', 'inazuma', 'sumeru'].forEach(n => list.push(['floor_' + n, 'assets/floor_' + n + '.webp'], ['bg_' + n, 'assets/bg_' + n + '.webp'], ['bg_' + n + '_small', 'assets/bg_' + n + '_small.webp']));

  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function prepareWhite(a, src) {
    const c = makeCanvas(src.width, src.height), x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    white[a] = c;
  }
  function silhouette(a) {
    const src = img['actor_' + a];
    if (src && !white[a]) prepareWhite(a, src);
    return white[a];
  }

  // Optional regions never hold up the title or the first stage. Missing
  // sheets fall back to the original patrol and the procedural boss art.
  const pending = new Set();
  function loadExtra(key) {
    if (img[key] || pending.has(key)) return;
    pending.add(key);
    const im = new Image(); im.decoding = 'async';
    im.onload = () => {
      pending.delete(key);
      img[key] = im;
    };
    im.onerror = () => pending.delete(key);
    im.src = 'assets/' + key + '.webp';
  }
  function loadStage(id) {
    loadExtra('fx_dendro_burst');
    const st = G.data.stages[id]; if (!st || !st.sheets) return;
    for (const a of st.sheets) loadExtra('actor_' + a);
    for (const fx of st.effects) loadExtra('fx_' + fx);
  }
  G.bus.on('runStart', R => loadStage(R.stageId));

  return {
    img, white, actors, makeCanvas, loadStage, silhouette,
    async load(onProgress) {
      // Keep successful images for retry. A failure never advances the meter.
      const missing = list.filter(([key]) => !img[key]), failed = [];
      let done = list.length - missing.length;
      const progress = () => onProgress?.(done, list.length);
      progress();
      await Promise.all(missing.map(([name, src]) => new Promise(resolve => {
        const im = new Image();
        const finish = ok => {
          clearTimeout(timeout); im.onload = im.onerror = null;
          if (ok) { img[name] = im; done++; progress(); }
          else failed.push(name);
          resolve();
        };
        const timeout = setTimeout(() => finish(false), 15000);
        im.onload = () => finish(true);
        im.onerror = () => finish(false);
        im.src = src;
      })));
      return failed;
    },
    prepare() {
      // Warm the opening encounter. Other hit flashes are cached at first use.
      for (const a of ['amber', 'slime', 'hilichurl']) silhouette(a);
    },
    /** tinted copy of an image using ctx.filter (e.g. 'hue-rotate(200deg)'); falls back to original when unsupported */
    tinted(name, filter) {
      const key = name + '|' + filter;
      if (tinted[key]) return tinted[key];
      const src = img[name]; if (!src) return null;
      const c = makeCanvas(src.width, src.height), x = c.getContext('2d');
      if ('filter' in x) x.filter = filter;
      x.drawImage(src, 0, 0);
      tinted[key] = c; return c;
    },
    /** glow sprite cache: radial gradient discs used for additive lighting */
    glow(color, size) {
      const key = 'glow|' + color + '|' + size;
      if (tinted[key]) return tinted[key];
      const c = makeCanvas(size, size), x = c.getContext('2d');
      const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, color); g.addColorStop(0.35, color.length === 7 ? color + '88' : color); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, size, size);
      tinted[key] = c; return c;
    },
  };
})();

/* ---------------- spatial hash for enemies ---------------- */
G.Grid = function (cell) {
  this.cell = cell || 2.5; this.map = new Map(); this.buckets = []; this.used = 0;
};
G.Grid.prototype.clear = function () {
  for (let i = 0; i < this.used; i++) this.buckets[i].length = 0;
  this.used = 0; this.map.clear();
};
G.Grid.prototype.key = function (cx, cy) { return (cx + 4096) * 8192 + (cy + 4096); };
G.Grid.prototype.insert = function (o) {
  const k = this.key(Math.floor(o.x / this.cell), Math.floor(o.y / this.cell));
  let b = this.map.get(k);
  if (!b) {
    b = this.buckets[this.used] || (this.buckets[this.used] = []);
    this.used++; this.map.set(k, b);
  }
  b.push(o);
};
/** calls fn(o) for every object whose centre is within r (+ its own radius) of (x,y). return true from fn to stop. */
G.Grid.prototype.query = function (x, y, r, fn) {
  const c = this.cell, x0 = Math.floor((x - r - 2) / c), x1 = Math.floor((x + r + 2) / c), y0 = Math.floor((y - r - 2) / c), y1 = Math.floor((y + r + 2) / c);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
    const b = this.map.get(this.key(cx, cy)); if (!b) continue;
    for (let i = 0; i < b.length; i++) {
      const o = b[i]; if (o.dead) continue;
      const dx = o.x - x, dy = o.y - y, rr = r + (o.r || 0);
      if (dx * dx + dy * dy <= rr * rr) { if (fn(o) === true) return; }
    }
  }
};
/** nearest living object to (x,y) within maxR, optional filter */
G.Grid.prototype.nearest = function (x, y, maxR, filter) {
  let best = null, bd = maxR * maxR;
  this.query(x, y, maxR, o => { if (filter && !filter(o)) return; const d = (o.x - x) ** 2 + (o.y - y) ** 2; if (d < bd) { bd = d; best = o; } });
  return best;
};
