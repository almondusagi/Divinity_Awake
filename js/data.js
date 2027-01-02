/* data.js — static game data: characters, enemies, stage timeline, permanent (mora) upgrades.
   Ported from the Luanti version (config.lua / sekaikan.md). Numbers are re-scaled to Genshin-like
   damage (hundreds/thousands) so numbers feel big. Balance owners may retune freely. */
'use strict';
G.data = {};

/* ---------------- characters ---------------- */
G.data.characters = {
  amber: {
    id: 'amber', name: 'アンバー', title: '偵察騎士', element: 'pyro', weapon: '弓', atlas: 'amber', portrait: 'amber',
    implemented: true,
    hp: 100, atk: 100, def: 100, speed: 4.0, pickup: 1.5,
    // un-upgraded normal attack is deliberately clumsy (slow bow, short auto-aim); home upgrades fix it (balance v5)
    atkInterval: 2.4, range: 8.5, chargedPeriod: 6.0,   // owner 2026-10-03: unified base stats
    energyCost: 50, skillCd: 20, burstCd: 60,
    skillName: 'ウサギ伯爵', burstName: '矢の雨', normalName: '炎の矢',
    passive: '炎の矢が当たった敵に 炎元素を付着',
    blurb: 'モンド唯一の偵察騎士。炎の矢と爆発で群れを焼き払う。',
  },
  xingqiu: {
    id: 'xingqiu', name: '行秋', title: '古華派の剣士', element: 'hydro', weapon: '片手剣', atlas: 'xingqiu', portrait: 'xingqiu',
    implemented: true, // 4-direction sheet: assets/actor_xingqiu.webp (owner pack)
    hp: 100, atk: 100, def: 100, speed: 4.0, pickup: 1.5,
    // melee: swords orbit around him. atkInterval = rest time between spins (long at first; 雷鳥の羽 shortens it)
    atkInterval: 2.4, range: 8.5,
    energyCost: 50, skillCd: 16, burstCd: 60,
    skillName: '古華剣・画雨籠山', burstName: '古華剣・裁雨留虹', normalName: '古華剣法・流水の舞',
    skillIcon: 'xq_skill', burstIcon: 'xq_burst', normalIcon: 'xq_blades',
    passive: '雨すだれの剣が消えると HP 6% 回復（虹剣勢）',
    kit: [
      ['xq_blades', '通常攻撃', '古華剣法・流水の舞', '剣が まわりをクルクル回る。敵に近づいて当てよう！（威力はアンバーの矢の2倍）'],
      ['xq_skill', '元素スキル　F / 右下ボタン', '古華剣・画雨籠山', '前へ水の2連斬り＋「雨すだれの剣」で受けるダメージDOWN。'],
      ['xq_burst', '元素爆発　Q / 右下ボタン', '古華剣・裁雨留虹', '向いている方向へ 雨の剣が降りそそぐ「五月雨斬り」！'],
      ['xq_blade', '固有天賦', '虹剣勢', '雨すだれの剣が消えると HPを6%回復する。'],
    ],
    blurb: '飛雲商会の次男坊。水の剣を回して群れに斬りこむ。',
  },
  ningguang: {
    id: 'ningguang', name: '凝光', title: '天権星', element: 'geo', weapon: '法器', portrait: 'ningguang', atlas: 'ningguang',
    implemented: true, // kit: js/ningguang.js (owner: NINGGUANG)
    unlock: { stage: 'mondstadt', mora: 10000 }, // UI: G.unlocks (silhouette until the stage is cleared, then buy)
    hp: 100, atk: 100, def: 100, speed: 4.0, pickup: 1.5,
    // normal: a volley of homing gold pebbles (7 at first, 25% ATK each = 1/4 of Amber's lv0 arrow) every atkInterval s
    atkInterval: 2.4, range: 8.5,
    energyCost: 50, skillCd: 14, burstCd: 60,
    skillName: '璇璣屏', burstName: '天権崩玉', normalName: '千金の石粒',
    skillIcon: 'ng_skill', burstIcon: 'ng_burst', normalIcon: 'ng_gems',
    passive: '屏風を通った石粒は 威力+30%',
    kit: [
      ['ng_gems', '通常攻撃', '千金の石粒', '黄色い石粒が 近くの敵へ 自動で飛んでいく！ 強化で粒がどんどん増える。'],
      ['ng_skill', '元素スキル　F / 右下ボタン', '璇璣屏', '前に岩の屏風を立てる（10秒）。敵も 敵の弾も 通れない！'],
      ['ng_burst', '元素爆発　Q / 右下ボタン', '天権崩玉', 'すべての石粒が 大きくなって 前へ一斉発射！ 威力10倍・貫通！'],
      ['ng_gem', '固有天賦', '屏風の加護', '璇璣屏を通りぬけた石粒は 威力+30%。'],
    ],
    blurb: '璃月七星の天権。宝石の雨で 群れを撃ちぬく。',
  },
  chongyun: {
    id: 'chongyun', name: '重雲', title: '方士の少年', element: 'cryo', weapon: '両手剣', portrait: 'chongyun', atlas: 'chongyun',
    implemented: true, // kit: js/chongyun.js (owner: CHONGYUN)
    unlock: { stage: 'mondstadt', mora: 10000 }, // UI: G.unlocks (silhouette until the stage is cleared, then buy)
    hp: 100, atk: 100, def: 100, speed: 4.0, pickup: 1.5,
    // melee: heavy greatsword sweeps. atkInterval = rest between swing chains (slow at first; 攻撃速度・霜の領域 shorten it)
    atkInterval: 2.4, range: 8.5,
    energyCost: 50, skillCd: 16, burstCd: 60,
    skillName: '霊刃・重華積霜', burstName: '霊刃・雲開星落', normalName: '滅邪四式',
    skillIcon: 'cy_skill', burstIcon: 'cy_burst', normalIcon: 'cy_sword',
    passive: '霜の領域が消えると 霊刃が落ちてくる（追氷剣）',
    kit: [
      ['cy_sword', '通常攻撃', '滅邪四式', '大剣で ドーンと薙ぎ払う！ 広い・重い・ふっとばす。止まると近くの敵に向く。'],
      ['cy_skill', '元素スキル　F / 右下ボタン', '霊刃・重華積霜', '地面をたたいて氷の衝撃＋「霜の領域」。中にいると攻撃が速く・氷元素に！'],
      ['cy_burst', '元素爆発　Q / 右下ボタン', '霊刃・雲開星落', '空から 巨大な霊刃が3本、敵の群れに つぎつぎ落ちてくる！'],
      ['cy_arc', '固有天賦', '追氷剣', '霜の領域が消えると、まん中に霊刃が落ちて 氷ダメージ。'],
    ],
    blurb: '純陽の体をもつ方士。大剣と氷の霊刃で 妖魔をはらう。',
  },
};
G.data.roster = ['amber', 'xingqiu', 'ningguang', 'chongyun'];

/* ---------------- enemies ----------------
   atlas: sprite sheet, h: drawn height (world units), r: collision radius, hp at 0:00 (scaled by stage growth),
   speed (units/s), dmg (contact / attack damage at 0:00; attacks use multiples of it), xp (energy particle value)
   ai: behaviour in G.enemyAI. burst (hopper): elemental discharge {r, color, hue, cd:[min,max]} */
G.data.enemies = {
  mote:    { name: '棍棒ヒルチャール', atlas: 'hilichurl', h: 2.0, r: 0.42, hp: 150,   speed: 1.5, dmg: 40, xp: 2, ai: 'melee', element: null },
  swift:   { name: '風スライム',       atlas: 'slime', filter: 'hue-rotate(-70deg) saturate(1.2)', h: 1.3, r: 0.35, hp: 85, speed: 2.0, dmg: 30, xp: 1, ai: 'hopper', element: 'anemo', hopT: 0.38, hopH: 0.7 },
  swarm:   { name: '水スライム',       atlas: 'slime', h: 1.05, r: 0.3, hp: 85, speed: 2.0, dmg: 30, xp: 1, ai: 'hopper', element: 'hydro' },
  volt:    { name: '雷スライム',       atlas: 'slime', filter: 'hue-rotate(60deg) saturate(1.6) brightness(1.05)', h: 1.3, r: 0.36, hp: 85, speed: 2.0, dmg: 30, xp: 2, ai: 'hopper', element: 'electro',
             burst: { r: 1.9, color: '#d59bff', hue: '#6a1fb0', cd: [4, 6] } },
  frost:   { name: '氷スライム',       atlas: 'slime', filter: 'hue-rotate(-25deg) saturate(0.45) brightness(1.45)', h: 1.3, r: 0.36, hp: 85, speed: 2.0, dmg: 30, xp: 2, ai: 'hopper', element: 'cryo',
             burst: { r: 2.1, color: '#9ff0ff', hue: '#1f6a8a', cd: [4.5, 6.5] } },
  shell:   { name: '大型岩スライム',   atlas: 'slime', filter: 'hue-rotate(-160deg) saturate(1.4) brightness(1.05)', h: 2.3, r: 0.7, hp: 255, speed: 1.0, dmg: 60, xp: 5, ai: 'hopper', element: 'geo', hopT: 0.6, hopH: 0.8,
             crush: { r: 2.2, cd: [5, 7.5] } },
  spitter: { name: '弓ヒルチャール',   atlas: 'archer', h: 2.0, r: 0.42, hp: 100, speed: 1.0, dmg: 40, xp: 3, ai: 'archer', element: null },
  charger: { name: '突撃ヒルチャール', atlas: 'hilichurl', filter: 'sepia(0.5) hue-rotate(-25deg) saturate(1.8)', h: 2.15, r: 0.46, hp: 80, speed: 3.0, dmg: 45, xp: 4, ai: 'charger', element: null },
  binder:  { name: 'ヒルチャール・シャーマン', atlas: 'shaman', h: 2.1, r: 0.44, hp: 200, speed: 1.0, dmg: 30, xp: 5, ai: 'shaman', element: 'hydro' },
  shielder:{ name: '盾ヒルチャール',   atlas: 'brute', filter: 'saturate(0.8) brightness(1.1)', h: 2.4, r: 0.55, hp: 400, speed: 1.0, dmg: 50, xp: 6, ai: 'rockthrower', element: 'geo' },
  elite:   { name: 'ヒルチャール暴徒', atlas: 'brute', h: 3.3, r: 0.85, hp: 3000, speed: 1.3, dmg: 100, xp: 15, ai: 'brute', element: null, elite: true },
  ruin:    { name: '遺跡守衛',         atlas: 'ruin', h: 5.2, r: 1.5, hp: 60000, speed: 0.9, dmg: 160, xp: 60, ai: 'ruin', element: null, boss: true, bossTitle: '古代の機械' },
  venti:   { name: 'ウェンティ',       atlas: 'venti', h: 2.7, r: 0.6, hp: 420000, speed: 1.4, dmg: 150, xp: 100, ai: 'venti', element: 'anemo', boss: true, final: true, bossTitle: '風神', icon: 'venti',
             lines: { low: '……ねえ、どうして逆らうの？　こんなに自由にしてあげたのに。', death: 'そっか……それがキミの選択なんだね。……風が、止んじゃった。' } },

  /* ---- v5 stages (owner: STAGE). Normal/elite HP & damage are further multiplied by the stage's `mul` (enemies.spawn);
         mid-bosses and gods carry their own numbers. ---- */
  // 璃月 (geo)
  geoslime:  { name: '岩スライム',     atlas: 'slime', filter: 'hue-rotate(-160deg) saturate(1.3) brightness(1.08)', h: 1.3, r: 0.36, hp: 85, speed: 2.0, dmg: 30, xp: 2, ai: 'hopper', element: 'geo', hopT: 0.5, hopH: 0.6 },
  geoshaman: { name: '岩のシャーマン', atlas: 'shaman', filter: 'sepia(0.85) saturate(2.2) hue-rotate(-18deg)', h: 2.1, r: 0.44, hp: 200, speed: 1.0, dmg: 30, xp: 5, ai: 'shaman', element: 'geo', orbColor: '#ffd24a' },
  geobrute:  { name: '岩兜の暴徒',     atlas: 'brute', filter: 'sepia(0.7) saturate(1.8) hue-rotate(-8deg) brightness(1.05)', h: 3.4, r: 0.88, hp: 3000, speed: 1.3, dmg: 100, xp: 16, ai: 'brute', element: 'geo', elite: true },
  spearman:  { name: '璃月の槍兵',     atlas: 'liyue_spearman', h: 2.15, r: 0.44, hp: 200, speed: 1.5, dmg: 50, xp: 3, ai: 'lancer', element: null },
  rock_drake: { name: '岩竜ヴィシャップ', atlas: 'rock_drake', h: 4.4, r: 1.35, hp: 130000, speed: 1.3, dmg: 170, xp: 70, ai: 'drake', element: 'geo', boss: true, bossTitle: '岩の古竜', mid: true },
  zhongli:   { name: '鍾離',           atlas: 'zhongli', h: 2.8, r: 0.62, hp: 1000000, speed: 1.2, dmg: 180, xp: 120, ai: 'zhongli', element: 'geo', boss: true, final: true, bossTitle: '岩神', icon: 'zhongli',
             lines: { low: '契約に背くというのか。……なぜ、定められた秩序に刃を向ける。', death: '……よかろう。それが、お前の選んだ道ならば。――この契約、ここに終わる。' } },
  // 稲妻 (electro)
  voltbig:   { name: '大型雷スライム', atlas: 'slime', filter: 'hue-rotate(60deg) saturate(1.7) brightness(1.02)', h: 2.3, r: 0.7, hp: 255, speed: 1.0, dmg: 60, xp: 5, ai: 'hopper', element: 'electro', hopT: 0.6, hopH: 0.8,
               crush: { r: 2.2, cd: [5.5, 8] }, burst: { r: 2.6, color: '#d59bff', hue: '#6a1fb0', cd: [5, 7] } },
  voltarcher:{ name: '雷弓ヒルチャール', atlas: 'archer', filter: 'hue-rotate(240deg) saturate(1.5)', h: 2.0, r: 0.42, hp: 100, speed: 1.0, dmg: 40, xp: 3, ai: 'archer', element: 'electro' },
  voltbrute: { name: '雷兜の暴徒',     atlas: 'brute', filter: 'hue-rotate(250deg) saturate(1.6) brightness(0.92)', h: 3.4, r: 0.88, hp: 3000, speed: 1.3, dmg: 100, xp: 16, ai: 'brute', element: 'electro', elite: true },
  ronin:     { name: '稲妻の浪人',     atlas: 'inazuma_ronin', h: 2.15, r: 0.44, hp: 200, speed: 1.5, dmg: 50, xp: 4, ai: 'ronin', element: 'electro' },
  storm_sentinel: { name: '雷嵐の番機', atlas: 'storm_sentinel', h: 3.6, r: 1.1, hp: 270000, speed: 1.2, dmg: 200, xp: 80, ai: 'sentinel', element: 'electro', boss: true, bossTitle: '雷の古代機械', mid: true },
  raiden:    { name: '雷電将軍',       atlas: 'raiden', h: 2.8, r: 0.6, hp: 2100000, speed: 1.5, dmg: 220, xp: 140, ai: 'raiden', element: 'electro', boss: true, final: true, bossTitle: '雷神', icon: 'raiden',
             lines: { low: '永遠を拒むのですか。……なぜ、与えられた安寧に背くのです。', death: '……これが、あなたの答え。ならば永遠は――ここで、潰えましょう。' } },
  // スメール (dendro)
  dendroslime: { name: '草スライム',   atlas: 'slime', filter: 'hue-rotate(-105deg) saturate(1.5) brightness(1.02)', h: 1.3, r: 0.36, hp: 85, speed: 2.0, dmg: 30, xp: 2, ai: 'hopper', element: 'dendro', hopT: 0.42, hopH: 0.65 },
  dendrobig: { name: '大型草スライム', atlas: 'slime', filter: 'hue-rotate(-105deg) saturate(1.6) brightness(0.95)', h: 2.3, r: 0.7, hp: 255, speed: 1.0, dmg: 60, xp: 5, ai: 'hopper', element: 'dendro', hopT: 0.6, hopH: 0.8,
               crush: { r: 2.3, cd: [5, 7.5] } },
  dendroshaman: { name: '草のシャーマン', atlas: 'shaman', filter: 'hue-rotate(75deg) saturate(1.3)', h: 2.1, r: 0.44, hp: 200, speed: 1.0, dmg: 30, xp: 5, ai: 'shaman', element: 'dendro', orbColor: '#8fd13a' },
  dendrobrute: { name: '草冠の暴徒',   atlas: 'brute', filter: 'hue-rotate(70deg) saturate(1.3) brightness(0.95)', h: 3.4, r: 0.88, hp: 3000, speed: 1.3, dmg: 100, xp: 16, ai: 'brute', element: 'dendro', elite: true },
  mercenary: { name: '砂漠の傭兵',     atlas: 'sumeru_mercenary', h: 2.2, r: 0.46, hp: 200, speed: 1.5, dmg: 50, xp: 4, ai: 'chopper', element: null },
  mushroom_beast: { name: '大茸の森獣', atlas: 'mushroom_beast', h: 4.4, r: 1.35, hp: 540000, speed: 0.95, dmg: 230, xp: 90, ai: 'shroom', element: 'dendro', boss: true, bossTitle: '胞子の主', mid: true },
  nahida:    { name: 'ナヒーダ',       atlas: 'nahida', h: 2.5, r: 0.55, hp: 4200000, speed: 1.4, dmg: 260, xp: 160, ai: 'nahida', element: 'dendro', boss: true, final: true, bossTitle: '草神', icon: 'nahida',
             lines: { low: 'どうして……？　夢を見ていれば、誰も傷つかずにすんだのに。', death: '……これが、あなたの選んだ答えなのね。……おやすみなさい。もう、夢は見られないけれど。' } },
  nahida_clone: { name: 'ナヒーダの幻影', atlas: 'nahida', filter: 'saturate(0.5) brightness(1.35) opacity(0.62)', h: 2.5, r: 0.5, hp: 60000, speed: 1.6, dmg: 150, xp: 0, ai: 'nahidaClone', element: 'dendro', noStageMul: true, clone: true },
};

/* ---------------- stage: Mondstadt (10 min) ----------------
   growth: [time, hpMul, dmgMul]  (interpolated)
   waves:  [time, spawnsPerSecond, maxAlive]   (≤230 alive)
   mixes:  [time, {kind: weight}]
   champion: [time, chance] a normal spawn becomes a golden-outlined champion (HP×4)
   events: scripted spawns — mini-boss every minute (精巧な宝箱), Ruin Guard at 5:00, Venti at 10:00.
           surge events: {surge:'ring'|'arc'|'wall', kinds:[…], count, radius, notice, rows, span, marchT, golden}
             (wiping a surge quickly → 群れボーナス chest; big surges carry one golden champion)
           treasure events: {treasure:true, reward, escape (s)} a fleeing gold hilichurl carrying a chest */
G.data.stages = {
  mondstadt: {
    id: 'mondstadt', name: 'モンドの風跡', sub: '星落ちの湖〜風立ちの地', duration: 600,
    order: 1, region: 'モンド', element: 'anemo', bg: 'title_bg', bgSmall: 'title_bg', floor: 'floor', boss: 'venti', bossName: 'ウェンティ',
    blurb: '風と自由の国。ヒルチャールとスライムの群れを ぬけて、風神に 挑め！', color: '#5cf2c8', requires: null,
    mul: { hp: 1, dmg: 1, speed: 1, rate: 1, cap: 1 }, midBoss: 'ruin', elite: 'elite',
    growth: [[0, 1, 0.8], [60, 1.25, 0.88], [120, 2.0, 1.0], [180, 3.0, 1.18], [240, 4.2, 1.4], [300, 5.6, 1.68], [360, 7.2, 1.88], [420, 9.2, 2.08], [480, 11.6, 2.3], [540, 14.4, 2.52], [600, 18, 2.75]],
    // balance v5: these are the rates for an UN-UPGRADED save (a slow start — Amber must kite). The spawner multiplies
    // rate/cap by the save's home-upgrade progress (G.spawner.powerK 0..1: rate ×(1+2.4k), cap ×(1+1.3k), ≤232 alive),
    // so a maxed save gets the old screen-filling horde (≈ ×3.4 / ×2.3).
    waves: [[0, 0.8, 12], [30, 1.0, 16], [60, 1.3, 20], [90, 1.6, 26], [120, 1.9, 32], [180, 2.4, 42], [240, 3.0, 54], [300, 3.5, 66], [360, 4.2, 80], [480, 5.2, 100], [540, 5.8, 112]],
    champion: [[0, 0], [230, 0], [240, 0.015], [540, 0.04]],
    mixes: [
      [0, { mote: 70, swarm: 30 }],
      [40, { mote: 55, swarm: 25, swift: 20 }],
      [85, { mote: 50, swarm: 20, swift: 16, spitter: 14 }],
      [140, { mote: 40, swarm: 12, swift: 13, spitter: 15, charger: 15, shielder: 5 }],
      [200, { mote: 34, swarm: 10, swift: 10, spitter: 14, charger: 14, shell: 8, shielder: 6, volt: 3 }],
      [270, { mote: 30, swarm: 10, swift: 8, spitter: 14, charger: 14, shell: 8, shielder: 8, volt: 4, binder: 4 }],
      [330, { mote: 28, swarm: 8, swift: 8, spitter: 14, charger: 14, shell: 9, shielder: 9, volt: 6, frost: 6, binder: 6 }],
      [450, { mote: 24, swarm: 6, swift: 8, spitter: 15, charger: 15, shell: 10, shielder: 10, volt: 7, frost: 7, binder: 8 }],
    ],
    events: [
      { time: 15, surge: 'arc', kinds: ['mote', 'swarm', 'swarm'], count: 9, radius: 11, notice: 'ヒルチャールが来た！', color: '#ffb347', golden: false },
      { time: 60, kind: 'elite', hpMul: 0.4, dmgMul: 0.55, reward: 'common', banner: 'ヒルチャール暴徒 出現！' },
      { time: 95, treasure: true, reward: 'common', escape: 22 },
      { time: 105, surge: 'wall', kinds: ['swarm', 'swarm', 'swift'], count: 24, rows: 2, radius: 13, span: 28, marchT: 7, notice: 'スライムの津波だ！', color: '#7fd6ff' },
      { time: 120, kind: 'elite', hpMul: 0.6, dmgMul: 0.7, reward: 'exquisite', banner: 'ヒルチャール暴徒 出現！' },
      { time: 150, surge: 'ring', kinds: ['swarm', 'swarm', 'swift'], count: 24, radius: 10, notice: 'スライムの大群にかこまれた！', color: '#7fd6ff' },
      { time: 180, kind: 'elite', hpMul: 1.0, dmgMul: 0.9, reward: 'exquisite', banner: 'ヒルチャール暴徒 出現！' },
      { time: 215, treasure: true, reward: 'exquisite', escape: 20 },
      { time: 240, kind: 'elite', hpMul: 1.2, reward: 'exquisite', banner: 'ヒルチャール暴徒の群れ！', count: 2 },
      { time: 270, surge: 'arc', kinds: ['mote', 'mote', 'charger', 'shielder'], count: 26, radius: 13, notice: 'ヒルチャールの行進だ！', color: '#ffb347' },
      { time: 300, kind: 'ruin', hpMul: 1, reward: 'precious', relic: true, banner: '遺跡守衛 起動', boss: true },
      { time: 340, treasure: true, reward: 'exquisite', escape: 20 },
      { time: 360, kind: 'elite', hpMul: 1.4, reward: 'exquisite', banner: 'ヒルチャール暴徒 出現！' },
      { time: 390, surge: 'ring', kinds: ['swarm', 'swift', 'volt', 'mote', 'mote'], count: 44, radius: 10.5, notice: '大包囲！ すき間をぬけろ！', color: '#ff7a9a' },
      { time: 420, kind: 'elite', hpMul: 1.6, reward: 'exquisite', banner: 'ヒルチャール暴徒の群れ！', count: 2 },
      { time: 455, surge: 'wall', kinds: ['swarm', 'swift', 'volt', 'frost', 'shell'], count: 52, rows: 3, radius: 13, span: 32, marchT: 8, notice: '大津波！ スライムの壁だ！', color: '#7fd6ff' },
      { time: 470, treasure: true, reward: 'precious', escape: 18, notice: '金色の宝箱ヒルチャール！ にがすな！' },
      { time: 480, kind: 'elite', hpMul: 1.8, reward: 'exquisite', banner: 'ヒルチャール暴徒 出現！' },
      { time: 510, surge: 'ring', kinds: ['spitter', 'spitter', 'binder'], count: 12, radius: 11.5, notice: '弓兵にねらわれている！', color: '#c890ff' },
      { time: 540, kind: 'elite', hpMul: 2.0, reward: 'exquisite', banner: '最後の暴徒たち！', count: 3 },
      { time: 570, surge: 'ring', kinds: ['mote', 'charger', 'frost', 'volt', 'shell'], count: 48, radius: 11, notice: '最後の大軍勢！', color: '#ff5a7a' },
      { time: 600, kind: 'venti', hpMul: 1, reward: 'luxurious', relic: true, banner: '風神 降臨', boss: true, final: true },
    ],
  },
};

/* ---------------- stages 2–4 (owner: STAGE) ----------------
   Same 10-minute shape as Mondstadt (growth curve shared); each stage multiplies normal/elite HP·damage·speed and the
   spawn rate/cap by `mul`, swaps the enemy mix to its element and ends with its god. Progress: requires = previous stage. */
(function () {
  const S = G.data.stages, M = S.mondstadt;
  const champ = [[0, 0], [200, 0], [210, 0.02], [540, 0.05]];
  /** event list builder: same timings as Mondstadt, stage-specific kinds / texts */
  function events(o) {
    const el = o.elite, ek = { kind: el };
    return [
      { time: 12, surge: 'arc', kinds: o.open, count: 10, radius: 11, notice: o.openText, color: o.color, golden: false },
      Object.assign({ time: 60, hpMul: 0.45, dmgMul: 0.6, reward: 'common', banner: o.eliteName + ' 出現！' }, ek),
      { time: 95, treasure: true, reward: 'common', escape: 22 },
      { time: 105, surge: 'wall', kinds: o.wall, count: 26, rows: 2, radius: 13, span: 28, marchT: 7, notice: o.wallText, color: o.color },
      Object.assign({ time: 120, hpMul: 0.7, dmgMul: 0.75, reward: 'exquisite', banner: o.eliteName + ' 出現！' }, ek),
      { time: 150, surge: 'ring', kinds: o.ring, count: 26, radius: 10, notice: o.ringText, color: o.color },
      Object.assign({ time: 180, hpMul: 1.0, dmgMul: 0.9, reward: 'exquisite', banner: o.eliteName + ' 出現！' }, ek),
      { time: 215, treasure: true, reward: 'exquisite', escape: 20 },
      Object.assign({ time: 240, hpMul: 1.2, reward: 'exquisite', banner: o.eliteName + 'の群れ！', count: 2 }, ek),
      { time: 270, surge: 'arc', kinds: o.march, count: 28, radius: 13, notice: o.marchText, color: '#ffb347' },
      { time: 300, kind: o.mid, hpMul: 1, reward: 'precious', relic: true, banner: o.midBanner, boss: true },
      { time: 340, treasure: true, reward: 'exquisite', escape: 20 },
      Object.assign({ time: 360, hpMul: 1.4, reward: 'exquisite', banner: o.eliteName + ' 出現！' }, ek),
      { time: 390, surge: 'ring', kinds: o.bigRing, count: 46, radius: 10.5, notice: '大包囲！ すき間をぬけろ！', color: '#ff7a9a' },
      Object.assign({ time: 420, hpMul: 1.6, reward: 'exquisite', banner: o.eliteName + 'の群れ！', count: 2 }, ek),
      { time: 455, surge: 'wall', kinds: o.bigWall, count: 54, rows: 3, radius: 13, span: 32, marchT: 8, notice: o.bigWallText, color: o.color },
      { time: 470, treasure: true, reward: 'precious', escape: 18, notice: '金色の宝箱ヒルチャール！ にがすな！' },
      Object.assign({ time: 480, hpMul: 1.8, reward: 'exquisite', banner: o.eliteName + ' 出現！' }, ek),
      { time: 510, surge: 'ring', kinds: o.snipers, count: 14, radius: 11.5, notice: '遠くからねらわれている！', color: '#c890ff' },
      Object.assign({ time: 540, hpMul: 2.0, reward: 'exquisite', banner: '最後の' + o.eliteName + 'たち！', count: 3 }, ek),
      { time: 570, surge: 'ring', kinds: o.last, count: 50, radius: 11, notice: '最後の大軍勢！', color: '#ff5a7a' },
      { time: 600, kind: o.boss, hpMul: 1, reward: 'luxurious', relic: true, banner: o.bossBanner, boss: true, final: true },
    ];
  }
  S.liyue = {
    id: 'liyue', name: '璃月の岩港', sub: '天衡山〜琥牢山', duration: 600,
    order: 2, region: '璃月', element: 'geo', bg: 'bg_liyue', bgSmall: 'bg_liyue_small', floor: 'floor_liyue', boss: 'zhongli', bossName: '鍾離',
    blurb: '契約と商いの港。かたい岩の敵が 行く手をふさぐ。岩神の 天星に 気をつけろ！', color: '#ffd24a', requires: 'mondstadt',
    mul: { hp: 2.2, dmg: 1.4, speed: 1.05, rate: 1.15, cap: 1.15 }, midBoss: 'rock_drake', elite: 'geobrute',
    growth: M.growth, waves: M.waves, champion: champ,
    mixes: [
      [0, { mote: 55, geoslime: 45 }],
      [40, { mote: 35, geoslime: 35, spitter: 15, spearman: 15 }],
      [85, { mote: 34, geoslime: 26, spitter: 15, shielder: 14, spearman: 11 }],
      [140, { mote: 28, geoslime: 20, spitter: 14, shielder: 16, spearman: 12, shell: 6, geoshaman: 4 }],
      [230, { mote: 24, geoslime: 18, spitter: 14, shielder: 17, spearman: 12, shell: 9, geoshaman: 6 }],
      [360, { mote: 20, geoslime: 18, spitter: 14, shielder: 18, spearman: 12, shell: 11, geoshaman: 8, swarm: 4 }],
    ],
    events: events({
      color: '#ffd24a', elite: 'geobrute', eliteName: '岩兜の暴徒', mid: 'rock_drake', midBanner: '岩竜ヴィシャップ 出現', boss: 'zhongli', bossBanner: '岩神 降臨',
      open: ['mote', 'geoslime', 'geoslime'], openText: '岩スライムが 転がってきた！',
      wall: ['geoslime', 'geoslime', 'shielder'], wallText: '岩スライムの 地すべりだ！',
      ring: ['shielder', 'mote', 'geoslime'], ringText: '盾ヒルチャールに かこまれた！',
      march: ['spearman', 'spearman', 'shielder', 'geoshaman'], marchText: '槍兵の大行進だ！',
      bigRing: ['geoslime', 'shell', 'mote', 'mote', 'shielder'], bigWall: ['geoslime', 'shell', 'shell', 'shielder', 'geoslime'], bigWallText: '大地すべり！ 岩の壁だ！',
      snipers: ['spitter', 'spitter', 'geoshaman'], last: ['mote', 'spearman', 'shell', 'shielder', 'geoshaman'],
    }),
  };
  S.inazuma = {
    id: 'inazuma', name: '稲妻の雷島', sub: '鳴神島〜白狐の野', duration: 600,
    order: 3, region: '稲妻', element: 'electro', bg: 'bg_inazuma', bgSmall: 'bg_inazuma_small', floor: 'floor_inazuma', boss: 'raiden', bossName: '雷電将軍',
    blurb: '永遠をめざす 雷の国。すばやい雷の敵と 一瞬の居合に ついていけるか！', color: '#c77dff', requires: 'liyue',
    mul: { hp: 4.5, dmg: 1.8, speed: 1.1, rate: 1.3, cap: 1.3 }, midBoss: 'storm_sentinel', elite: 'voltbrute',
    growth: M.growth, waves: M.waves, champion: champ,
    mixes: [
      [0, { mote: 50, volt: 50 }],
      [40, { mote: 30, volt: 40, voltarcher: 16, ronin: 14 }],
      [85, { mote: 30, volt: 34, voltarcher: 16, ronin: 14, swarm: 6 }],
      [140, { mote: 24, volt: 30, voltarcher: 15, ronin: 15, swarm: 8, voltbig: 5, binder: 3 }],
      [270, { mote: 20, volt: 28, voltarcher: 15, ronin: 16, swarm: 6, voltbig: 9, binder: 6 }],
      [400, { mote: 18, volt: 26, voltarcher: 15, ronin: 16, swarm: 6, voltbig: 12, binder: 6, frost: 4 }],
    ],
    events: events({
      color: '#c77dff', elite: 'voltbrute', eliteName: '雷兜の暴徒', mid: 'storm_sentinel', midBanner: '雷嵐の番機 起動', boss: 'raiden', bossBanner: '雷神 降臨',
      open: ['mote', 'volt', 'volt'], openText: '雷スライムが はじけてる！',
      wall: ['volt', 'volt', 'swarm'], wallText: '雷スライムの 津波だ！',
      ring: ['volt', 'ronin', 'mote'], ringText: '雷の群れに かこまれた！',
      march: ['ronin', 'ronin', 'mote', 'voltarcher'], marchText: '浪人たちの 斬りこみだ！',
      bigRing: ['volt', 'volt', 'ronin', 'mote', 'voltbig'], bigWall: ['volt', 'volt', 'voltbig', 'swarm', 'frost'], bigWallText: '大津波！ 雷の壁だ！',
      snipers: ['voltarcher', 'voltarcher', 'binder'], last: ['ronin', 'voltbig', 'volt', 'mote', 'voltarcher'],
    }),
  };
  S.sumeru = {
    id: 'sumeru', name: 'スメールの樹海', sub: '雨林〜知恵の樹', duration: 600,
    order: 4, region: 'スメール', element: 'dendro', bg: 'bg_sumeru', bgSmall: 'bg_sumeru_small', floor: 'floor_sumeru', boss: 'nahida', bossName: 'ナヒーダ',
    blurb: '知恵の国の 深い森。草の敵は 炎で燃え、雷で激化、水で開花！ 最強の草神が 待つ。', color: '#8fd13a', requires: 'inazuma',
    mul: { hp: 9, dmg: 2.4, speed: 1.15, rate: 1.45, cap: 1.45 }, midBoss: 'mushroom_beast', elite: 'dendrobrute',
    growth: M.growth, waves: M.waves, champion: champ,
    mixes: [
      [0, { mote: 45, dendroslime: 55 }],
      [40, { mote: 35, dendroslime: 45, swarm: 20 }],
      [85, { mote: 24, dendroslime: 35, swarm: 12, spitter: 11, dendroshaman: 10, mercenary: 8 }],
      [140, { mote: 24, dendroslime: 30, swarm: 10, spitter: 12, dendroshaman: 10, mercenary: 9, dendrobig: 5 }],
      [270, { mote: 20, dendroslime: 28, swarm: 9, spitter: 12, dendroshaman: 10, mercenary: 10, dendrobig: 9, volt: 4 }],
      [400, { mote: 18, dendroslime: 26, swarm: 8, spitter: 12, dendroshaman: 11, mercenary: 10, dendrobig: 12, volt: 5 }],
    ],
    events: events({
      color: '#8fd13a', elite: 'dendrobrute', eliteName: '草冠の暴徒', mid: 'mushroom_beast', midBanner: '大茸の森獣 出現', boss: 'nahida', bossBanner: '草神 降臨',
      open: ['mote', 'dendroslime', 'dendroslime'], openText: '草スライムが わいてきた！',
      wall: ['dendroslime', 'dendroslime', 'swarm'], wallText: '草スライムの 大波だ！',
      ring: ['dendroslime', 'mote', 'swarm'], ringText: '森の群れに かこまれた！',
      march: ['mote', 'mercenary', 'dendroshaman', 'mote'], marchText: '砂漠の傭兵団が 来た！',
      bigRing: ['dendroslime', 'dendroslime', 'mote', 'mercenary', 'dendrobig'], bigWall: ['dendroslime', 'dendrobig', 'swarm', 'dendrobig', 'volt'], bigWallText: '大波！ 森がおしよせる！',
      snipers: ['spitter', 'spitter', 'dendroshaman'], last: ['mercenary', 'dendrobig', 'dendroslime', 'mote', 'dendroshaman'],
    }),
  };

  // v6 already supplies distinct regional enemies with their own AI and art.
  // Preload only the active stage. Keep the base atlases as a fallback.
  function patrol(stage, scout, guardian, effects) {
    const enemy = G.data.enemies;
    enemy[scout].fallbackAtlas = enemy.mote.atlas;
    enemy[guardian].fallbackAtlas = enemy[stage.elite].atlas;
    stage.sheets = [enemy[scout].atlas, enemy[guardian].atlas];
    stage.effects = effects;
  }
  patrol(S.liyue, 'spearman', 'rock_drake', ['rock_pillar', 'meteor']);
  patrol(S.inazuma, 'ronin', 'storm_sentinel', ['lightning_slash']);
  patrol(S.sumeru, 'mercenary', 'mushroom_beast', ['dendro_burst', 'dream_pattern']);
})();

/* ---------------- 天賦の星図 (owner: TALENT) — permanent upgrades bought with Mora, PER CHARACTER (v6) ----------------
   Owner 2026-10-03: every character owns its OWN complete star map (levels bought for one never affect another), and
   every map has the SAME layout (G.data.metaTree): 6 branches, each about one theme only —
     left  (わざ):   通常攻撃の星 / 元素スキルの星 / 元素爆発の星
     right (ちから): 攻撃の星 / 守りの星 / 宝の星
   G.data.meta = node templates (generic text). G.data.metaText[charId][key] overrides name/desc/glyph/max/per/cost for
   that character's kit (e.g. n_sp = 狙い撃ち for Amber, 剣の本数 for Xingqiu …). Always read a node through
   G.progression.metaDef(key, charId). Levels: G.save.data.metaC[charId][key] (G.progression.metaLevels(charId)).
   per: value added per level (pct: fraction shown as %). cost(level) = base × growth^level (rounded up to 10). */
G.data.meta = {
  // 通常攻撃の星
  n_dmg:      { name: '通常攻撃の威力', glyph: 'arrows', desc: '通常攻撃のダメージ +8%',     max: 10, per: 0.08, pct: true, base: 50,  growth: 1.25 },
  n_spd:      { name: '通常攻撃の速さ', glyph: 'haste',  desc: '通常攻撃が速くなる +8%',     max: 10, per: 0.08, pct: true, base: 60,  growth: 1.27 },
  range:      { name: '射程',           glyph: 'eye',    desc: '通常攻撃がとどく距離 +10%', max: 8,  per: 0.10, pct: true, base: 60,  growth: 1.3 },
  n_sp:       { name: '通常攻撃の数',   glyph: 'arrows', desc: '通常攻撃の数 +1',            max: 3,  per: 1,               base: 700, growth: 3.2 },
  n_ks:       { name: '通常攻撃の極み', glyph: 'star',   desc: '',                           max: 1,  per: 1,               base: 1800, keystone: true },
  // 元素スキルの星
  s_dmg:      { name: '元素スキルの威力', glyph: 'boom', desc: '元素スキルのダメージ +10%', max: 10, per: 0.10, pct: true, base: 60,  growth: 1.25 },
  s_cd:       { name: 'スキルの待ち時間', glyph: 'haste', desc: '元素スキルのクールタイム -5%', max: 6, per: 0.05, pct: true, neg: true, base: 100, growth: 1.35 },
  s_sp:       { name: 'スキルの技',     glyph: 'star',   desc: '',                           max: 3,  per: 0.10, pct: true, base: 300, growth: 1.8 },
  s_ks:       { name: 'スキルの極み',   glyph: 'star',   desc: '',                           max: 1,  per: 1,               base: 1800, keystone: true },
  // 元素爆発の星
  q_dmg:      { name: '元素爆発の威力', glyph: 'rain',   desc: '元素爆発のダメージ +10%',    max: 10, per: 0.10, pct: true, base: 60,  growth: 1.25 },
  recharge:   { name: '元素チャージ効率', glyph: 'er',   desc: 'エネルギー回収 +8%',         max: 5,  per: 0.08, pct: true, base: 150, growth: 1.4 },
  q_cd:       { name: '爆発の待ち時間', glyph: 'haste',  desc: '元素爆発のクールタイム -5%', max: 6,  per: 0.05, pct: true, neg: true, base: 100, growth: 1.35 },
  ks_burst:   { name: '風の翼',         glyph: 'er',     desc: '出撃した時から 元素爆発が満タン・元素爆発のダメージ +20%', max: 1, per: 1, base: 2000, keystone: true },
  // 攻撃の星
  power:      { name: '攻撃力',         glyph: 'atk',    desc: '攻撃力 +10%',                max: 20, per: 0.10, pct: true, base: 40,  growth: 1.2 },
  crit_rate:  { name: '会心率',         glyph: 'cr',     desc: '会心率 +4%',                 max: 10, per: 0.04, pct: true, base: 120, growth: 1.3 },
  crit_damage:{ name: '会心ダメージ',   glyph: 'cd',     desc: '会心ダメージ +10%',          max: 10, per: 0.10, pct: true, base: 120, growth: 1.3 },
  ks_fire:    { name: '烈火の心',       glyph: 'boom',   desc: '全ダメージ +10%',            max: 3,  per: 0.10, pct: true, base: 1500, growth: 1.8, keystone: true },
  // 守りの星
  vitality:   { name: '最大HP',         glyph: 'hp',     desc: '最大HP +10%',                max: 15, per: 0.10, pct: true, base: 40,  growth: 1.22 },
  defense:    { name: '防御力',         glyph: 'def',    desc: '防御力 +10',                 max: 10, per: 10,              base: 70,  growth: 1.3 },
  speed:      { name: '移動速度',       glyph: 'speed',  desc: '移動速度 +4%',               max: 8,  per: 0.04, pct: true, base: 50,  growth: 1.3 },
  ks_guard:   { name: '不屈の心',       glyph: 'revive', desc: '1回だけ HP50% で復活！ 出撃時に シールド（HP30%）', max: 1, per: 1, base: 2000, keystone: true },
  // 宝の星
  gather:     { name: '回収範囲',       glyph: 'magnet', desc: '回収範囲 +10%',              max: 5,  per: 0.10, pct: true, base: 60,  growth: 1.35 },
  wisdom:     { name: '風の知恵',       glyph: 'book',   desc: '経験値 +6%（レベルアップが早くなる）', max: 15, per: 0.06, pct: true, base: 50, growth: 1.22 },
  mora:       { name: 'モラ獲得量',     glyph: 'mora',   desc: 'モラ獲得量 +10%',            max: 10, per: 0.10, pct: true, base: 80,  growth: 1.3 },
  chest:      { name: '宝箱発見率',     glyph: 'chest',  desc: '宝箱が出やすくなる +15%',    max: 5,  per: 0.15, pct: true, base: 160, growth: 1.4 },
  reroll:     { name: '引き直し',       glyph: 'reroll', desc: 'レベルアップの引き直し +1回', max: 3, per: 1,               base: 300, growth: 2.2 },
  ks_luck:    { name: '幸運の星',       glyph: 'star',   desc: '金色カード・大当たりが出やすい +50%', max: 3, per: 0.5, pct: true, base: 1500, growth: 1.8, keystone: true },
};
G.data.metaOrder = ['n_dmg', 'n_spd', 'range', 'n_sp', 'n_ks', 's_dmg', 's_cd', 's_sp', 's_ks', 'q_dmg', 'recharge', 'q_cd', 'ks_burst',
  'power', 'crit_rate', 'crit_damage', 'ks_fire', 'vitality', 'defense', 'speed', 'ks_guard', 'gather', 'wisdom', 'mora', 'chest', 'reroll', 'ks_luck'];
/* 天賦の星図 layout — identical for every character (viewBox 400×300, root at centre).
   Rows: top / middle / bottom; left side grows to the left (わざ), right side to the right (ちから).
   Main lane: d = 42, 84, 126, 172 from the centre. Side nodes (射程・引き直し・宝箱) sit half a step out, toward the middle row.
   parent: node that needs Lv1+ first. br: branch key. */
G.data.metaTree = (function () {
  const L = d => 200 - d, Rr = d => 200 + d, T = 40, M = 150, B = 260, TS = 84, BS = 216;
  return {
    root: { x: 200, y: 150 },
    branches: {
      nrm: { name: '通常攻撃の星', c: '#ff9a5c', row: T, side: -1 }, skl: { name: '元素スキルの星', c: '#c08cff', row: M, side: -1 },
      bst: { name: '元素爆発の星', c: '#5cc8ff', row: B, side: -1 },
      atk: { name: '攻撃の星', c: '#ff6b78', row: T, side: 1 }, def: { name: '守りの星', c: '#6ff09a', row: M, side: 1 },
      gold: { name: '宝の星', c: '#ffd24a', row: B, side: 1 },
    },
    nodes: {
      n_dmg: { x: L(42), y: T, parent: 'root', br: 'nrm' }, n_spd: { x: L(84), y: T, parent: 'n_dmg', br: 'nrm' },
      n_sp: { x: L(126), y: T, parent: 'n_spd', br: 'nrm' }, n_ks: { x: L(172), y: T, parent: 'n_sp', br: 'nrm' },
      range: { x: L(63), y: TS, parent: 'n_dmg', br: 'nrm' },
      s_dmg: { x: L(42), y: M, parent: 'root', br: 'skl' }, s_cd: { x: L(84), y: M, parent: 's_dmg', br: 'skl' },
      s_sp: { x: L(126), y: M, parent: 's_cd', br: 'skl' }, s_ks: { x: L(172), y: M, parent: 's_sp', br: 'skl' },
      q_dmg: { x: L(42), y: B, parent: 'root', br: 'bst' }, recharge: { x: L(84), y: B, parent: 'q_dmg', br: 'bst' },
      q_cd: { x: L(126), y: B, parent: 'recharge', br: 'bst' }, ks_burst: { x: L(172), y: B, parent: 'q_cd', br: 'bst' },
      power: { x: Rr(42), y: T, parent: 'root', br: 'atk' }, crit_rate: { x: Rr(84), y: T, parent: 'power', br: 'atk' },
      crit_damage: { x: Rr(126), y: T, parent: 'crit_rate', br: 'atk' }, ks_fire: { x: Rr(172), y: T, parent: 'crit_damage', br: 'atk' },
      vitality: { x: Rr(42), y: M, parent: 'root', br: 'def' }, defense: { x: Rr(84), y: M, parent: 'vitality', br: 'def' },
      speed: { x: Rr(126), y: M, parent: 'defense', br: 'def' }, ks_guard: { x: Rr(172), y: M, parent: 'speed', br: 'def' },
      gather: { x: Rr(42), y: B, parent: 'root', br: 'gold' }, wisdom: { x: Rr(84), y: B, parent: 'gather', br: 'gold' },
      mora: { x: Rr(126), y: B, parent: 'wisdom', br: 'gold' }, ks_luck: { x: Rr(172), y: B, parent: 'mora', br: 'gold' },
      reroll: { x: Rr(63), y: BS, parent: 'gather', br: 'gold' }, chest: { x: Rr(147), y: BS, parent: 'mora', br: 'gold' },
    },
  };
})();
/* per-character kit texts / special nodes. Effects: G.progression.baseStats / applyCharStars. */
G.data.metaText = {
  amber: {
    n_dmg: { name: '炎の矢の威力', desc: '炎の矢のダメージ +8%' },
    n_spd: { name: '矢を撃つ速さ', desc: '炎の矢を はやく撃てる +8%' },
    range: { desc: '矢がとどく距離 +10%（遠くの敵もねらう）' },
    n_sp: { name: '狙い撃ち', glyph: 'boom', desc: 'ときどき 大きな炎の矢「狙い撃ち」を撃てるようになる', max: 1, base: 2000 },
    n_ks: { name: '百発百中', glyph: 'eye', desc: '狙い撃ちが 25% はやく撃てる（「狙い撃ち」の星が ひつよう）' },
    s_dmg: { name: '伯爵の火薬', desc: 'ウサギ伯爵のダメージ +10%' },
    s_cd: { name: '伯爵のおかわり', desc: 'ウサギ伯爵のクールタイム -5%' },
    s_sp: { name: '伯爵の大爆発', glyph: 'boom', desc: 'ウサギ伯爵の爆発が大きくなる +10%' },
    s_ks: { name: '伯爵ふたり', glyph: 'star', desc: 'ウサギ伯爵を 2回 ためて使える' },
    q_dmg: { name: '矢の雨の威力', desc: '矢の雨のダメージ +10%' },
  },
  xingqiu: {
    n_dmg: { name: '剣の威力', glyph: 'blade', desc: '回る剣のダメージ +8%' },
    n_spd: { name: '剣の回る速さ', desc: '剣が また回るまでの時間が みじかい +8%' },
    range: { desc: '剣の輪が大きくなる +10%（最大+40%）' },
    n_sp: { name: '剣の本数', glyph: 'blade', desc: '回る剣 +1本' },
    n_ks: { name: '流水の心', glyph: 'haste', desc: '剣の休み時間 -15%（すぐ また回る）' },
    s_dmg: { name: '画雨籠山の威力', glyph: 'blade', desc: '元素スキルのダメージ +10%' },
    s_sp: { name: '雨すだれの守り', glyph: 'shield', desc: '雨すだれの剣がある間 受けるダメージ -5%', per: 0.05 },
    s_ks: { name: '虹剣勢', glyph: 'blade', desc: '雨すだれの剣 +2本' },
    q_dmg: { name: '裁雨留虹の威力', desc: '元素爆発のダメージ +10%' },
  },
  ningguang: {
    n_dmg: { name: '石粒の威力', glyph: 'gem', desc: '石粒のダメージ +8%' },
    n_spd: { name: '石粒を飛ばす速さ', desc: '石粒を はやく飛ばせる +8%' },
    range: { desc: '石粒がねらう距離 +10%（遠くの敵もねらう）' },
    n_sp: { name: '石粒の数', glyph: 'gem', desc: '一度に飛ばす石粒 +2粒' },
    n_ks: { name: '宝石の輝き', glyph: 'gem', desc: '一度に飛ばす石粒 +3粒' },
    s_dmg: { name: '璇璣屏の威力', glyph: 'def', desc: '元素スキルのダメージ +10%' },
    s_sp: { name: '大きな屏風', glyph: 'def', desc: '璇璣屏が長くなる +10%' },
    s_ks: { name: '砕ける屏風', glyph: 'boom', desc: '璇璣屏が こわれる時 岩の大爆発！' },
    q_dmg: { name: '天権崩玉の威力', glyph: 'gem', desc: '元素爆発のダメージ +10%' },
  },
  chongyun: {
    n_dmg: { name: '大剣の威力', glyph: 'gsword', desc: '薙ぎ払いのダメージ +8%' },
    n_spd: { name: '大剣を振る速さ', desc: '大剣の休み時間が みじかい +8%' },
    range: { desc: '大剣がとどく距離 +10%（最大+40%）' },
    n_sp: { name: '連撃の数', glyph: 'gsword', desc: '1回に振る数 +1（最大6連撃）' },
    n_ks: { name: '剛の剣', glyph: 'eye', desc: '大剣がとどく距離 +15%' },
    s_dmg: { name: '重華積霜の威力', glyph: 'snow', desc: '元素スキルのダメージ +10%' },
    s_sp: { name: '霜の加速', glyph: 'haste', desc: '霜の領域の中で 攻撃が速い +5%', per: 0.05 },
    s_ks: { name: '広がる霜', glyph: 'snow', desc: '霜の領域が 30% 広くなる' },
    q_dmg: { name: '雲開星落の威力', glyph: 'cd', desc: '元素爆発のダメージ +10%' },
  },
};
/** node definition for one character (template + kit overrides) — G.progression.metaDef is the public helper */
G.data.metaDefFor = function (key, charId) {
  const d = G.data.meta[key]; if (!d) return d;
  const t = charId && G.data.metaText[charId] && G.data.metaText[charId][key];
  return t ? Object.assign({}, d, t) : d;
};
G.data.metaCost = function (key, level, charId) {
  const d = G.data.metaDefFor(key, charId); const base = d ? d.base : 100;
  return Math.ceil(base * Math.pow(d && d.growth || 1.38, level) / 10) * 10;
};
/* The OLD shared star map (before v6) — kept ONLY to refund the Mora spent on it (G.progression.migrateMeta).
   key: [base, growth, max]; sp_<char>_n/s/q = [120, 1.45, 5], sp_<char>_k = [1800, 1.38, 1]. */
G.data.metaOld = {
  power: [40, 1.2, 20], haste: [50, 1.22, 15], multishot: [700, 3.2, 3], vitality: [40, 1.22, 15], defense: [70, 1.3, 10],
  speed: [50, 1.3, 8], range: [60, 1.3, 8], recharge: [150, 1.4, 5], crit_rate: [120, 1.3, 10], crit_damage: [120, 1.3, 10],
  gather: [60, 1.35, 5], mora: [80, 1.3, 10], chest: [160, 1.4, 5], reroll: [300, 2.2, 3], revival: [1200, 1.38, 1],
  wisdom: [50, 1.22, 15], ks_fire: [1500, 1.8, 3], ks_guard: [2000, 1.38, 1], ks_burst: [2000, 1.38, 1], ks_luck: [1500, 1.8, 3],
};
G.data.metaCostOld = function (key, level) {
  let o = G.data.metaOld[key];
  const sp = /^sp_[a-z]+_([nsqk])$/.exec(key);
  if (!o && sp) o = sp[1] === 'k' ? [1800, 1.38, 1] : [120, 1.45, 5];
  if (!o || level >= o[2]) return 0;
  return Math.ceil(o[0] * Math.pow(o[1], level) / 10) * 10;
};
/** XP (element particles) needed to go from level L to L+1  (balance v5).
   Un-upgraded: Lv2–3 in the first minute, ~Lv6 at 3:00. With 風の知恵/回収 + more kills the same curve flies by
   (maxed save: ~Lv20 at 3:00, 40+ in a full run). */
G.data.xpNeed = function (level) {
  // Two quick choices to establish the build before the first elite.
  if (level === 1) return 10;
  if (level === 2) return 24;
  const n = level - 1;
  return Math.round(16 + 14 * n + 2 * n * n + 0.06 * n * n * n);
};
