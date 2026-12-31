/* skill-preview.js — one numerical presentation contract for acquisition,
   chest results, owned skills and catalogue. Never apply a skill to the live
   run to preview it. Recompute the same stats and use the combat-kit getters. */
'use strict';
G.skillPreview = (function () {
  const n = (v,k=2) => String(Math.round((v+Number.EPSILON)*10**k)/10**k);
  const pct = v => n(v*100,1)+'%';
  const sign = (v,f) => (v>1e-8?'+':v<-1e-8?'−':'')+f(Math.abs(v));
  const stat = (k,d=0) => R=>R.stats[k]??d;
  const lv = (R,k) => R.levels[k]||0;
  const d = (label,get,unit='',kind='absolute',digits=2) => ({label,get,unit,kind,digits});
  const number = (label,get,unit='',digits=2) => d(label,get,unit,'absolute',digits);
  const coeff = (label,get) => d(label,get,'%','percent',1);
  const relative = (label,get,unit='',digits=2) => d(label,get,unit,'relative',digits);
  // This is the actual coefficient used by hit(), including the character's
  // current damage bonuses but excluding random variation, enemies, crits and reactions.
  const dmg = (fn,el) => R=>fn(R)*(1+(R.stats.dmgBonus||0)+(R.stats.elBonus?.[typeof el==='function'?el(R):el]||0));
  const amber = ()=>G.amber, xq=()=>G.xingqiu, ng=()=>G.ningguang, cy=()=>G.chongyun;
  const cyElement = R=>R.evolved.evo_cy_normal||R.wstate?.cyIn?'cryo':'physical';
  const amberArrow = dmg(R=>amber().arrowMul(R),'pyro');
  const amberBunny = dmg(R=>amber().bunnyMul(R)*(R.evolved.evo_amber_skill?1.25:1),'pyro');
  const amberBurst = dmg(R=>amber().burstMul(R),'pyro');
  const cySwing = dmg(R=>cy().swingMul(R)*(R.evolved.evo_cy_normal?1.1:1),cyElement);
  const normalInterval = R=>({amber:()=>amber().arrowInterval(R),xingqiu:()=>xq().restTime(R),ningguang:()=>ng().volleyInterval(R),chongyun:()=>cy().restTime(R)})[R.charId]();
  const xqDr = R=>1-(1-(R.stats.dmgReduction||0))*(1-(R.stats.xqRainDR??0.2));
  const L = (el,key,scale=1)=>R=>{const v=G.launcherValues(R,el,lv(R,'launcher_'+el))[key];return v===undefined?undefined:v*scale};
  const LM=(el,k='mul')=>dmg(L(el,k),el);
  const M={};
  const put=(k,rows,notes=()=>[])=>{M[k]={rows,notes}};
  const note=(...s)=>()=>s;
  put('amber_normal',[coeff('矢の威力',amberArrow),relative('連射速度',R=>1/amber().arrowInterval(R),'回/秒')]);
  put('amber_arrows',[number('矢の本数',R=>amber().arrowCounts(R).total,'本',0)],R=>amber().arrowCounts(R).extra?['うち凸による追加矢 '+amber().arrowCounts(R).extra+'本（威力'+pct(R.stats.extraArrowMul??0.6)+'）']:[]);
  put('amber_pierce',[number('最大命中数',R=>amber().arrowPierce(R)+1,'体',0)]);
  put('amber_skill',[coeff('伯爵の爆発威力',amberBunny)]);
  put('amber_burst',[coeff('矢1ヒットの威力',amberBurst),number('降る時間',R=>amber().burstLife(R),'秒')]);
  put('explosion_radius',[relative('爆発範囲',stat('explosionMul',1),'倍')]);
  put('xq_blades',[number('回る剣の本数',R=>xq().bladeCount(R),'本',0)]);
  put('xq_spin',[number('回転速度',R=>xq().spinRev(R),'回/秒'),number('旋回時間',R=>xq().spinDur(R),'秒')]);
  put('xq_power',[coeff('剣の威力',dmg(R=>xq().bladeMul(R),'hydro'))]);
  put('xq_feather',[relative('通常攻撃の待ち時間',normalInterval,'秒')]);
  put('xq_skill',[coeff('斬撃の威力',dmg(R=>xq().skillMul(R),'hydro')),coeff('雨すだれ中の軽減率',xqDr)]);
  put('xq_burst',[coeff('剣1本の威力',dmg(R=>xq().burstMul(R)*(1+(R.stats.burstBonus||0)),'hydro')),number('降る時間',R=>xq().burstLife(R),'秒'),number('1波の剣（最大）',R=>xq().burstCount(R,lv(R,'xq_burst'),2),'本',0)]);
  put('ng_gems',[number('石粒の数',R=>ng().gemCount(R),'粒',0)]);
  put('ng_power',[coeff('石粒1粒の威力',dmg(R=>ng().gemMul(R),'geo'))]);
  put('ng_skill',[coeff('屏風の威力',dmg(R=>ng().skillMul(R),'geo')),number('屏風の長さ',R=>ng().wallLength(R))]);
  put('ng_burst',[relative('宝石の大きさ',R=>ng().burstValues(R).sizeK,'倍'),number('一斉発射',R=>ng().burstValues(R).volleys,'回',0)],R=>{const a=R.stats.ngBurstLv||0;return a>=5?['命中すると岩が爆発']:[]});
  put('cy_power',[coeff('薙ぎ払いの威力',cySwing)]);
  put('cy_arc',[number('とどく距離',R=>cy().reach(R)),number('扇の広さ',R=>cy().halfArc(R)*360/Math.PI,'°',1)]);
  put('cy_combo',[number('連撃数',R=>cy().chainLen(R),'連撃',0)],R=>cy().chainLen(R)>=3?['最後は全周たたきつけ']:[]);
  put('cy_skill',[coeff('衝撃の威力',dmg(R=>cy().skillMul(R),'cryo')),coeff('領域内の攻撃速度補正',stat('cyHaste',0.15))]);
  put('cy_burst',[coeff('霊刃1本の威力',dmg(R=>cy().burstValues(R).mul,'cryo')),number('霊刃の数',R=>cy().burstValues(R).n,'本',0)]);
  put('launcher_pyro',[coeff('爆弾の威力',LM('pyro')),number('投げる爆弾',L('pyro','count'),'個',0)],R=>lv(R,'launcher_pyro')===1?['人形爆弾を投げる・'+n(L('pyro','cd')(R))+'秒ごと']:[]);
  put('launcher_hydro',[coeff('1ヒットの威力',LM('hydro')),number('半径',L('hydro','radius')),number('持続時間',L('hydro','life'),'秒')],R=>lv(R,'launcher_hydro')===1?['水たまりを作る']:[]);
  put('launcher_electro',[coeff('連鎖雷の威力',LM('electro')),number('最大命中数',R=>{const j=L('electro','jumps')(R);return j===undefined?undefined:j+1},'体',0)],R=>lv(R,'launcher_electro')===1?['最初の敵には威力×1.25']:[]);
  put('launcher_dendro',[coeff('草むらの威力',LM('dendro')),number('投げるポット',L('dendro','count'),'個',0)],R=>lv(R,'launcher_dendro')===1?['0.6秒ごとに攻撃・'+n(L('dendro','life')(R))+'秒間']:[]);
  put('launcher_anemo',[coeff('風の威力',LM('anemo')),number('半径',L('anemo','radius')),number('持続時間',L('anemo','life'),'秒')],R=>lv(R,'launcher_anemo')===1?['敵を吸い込む']:[]);
  put('launcher_cryo',[number('雪の時間',L('cryo','life'),'秒')],note('全体に氷を付着'));
  put('launcher_geo',[coeff('落下威力',LM('geo')),coeff('衝撃波の威力',LM('geo','wave')),number('設置数',L('geo','count'),'個',0)],R=>lv(R,'launcher_geo')===1?['岩の造形物＋衝撃波']:[]);
  put('attack',[relative('攻撃力',stat('atk'),'',1)]);
  put('hp',[relative('最大HP',R=>Math.round(R.stats.maxHp),'',0)],note('HPも回復'));
  put('defense',[number('防御力',stat('def'),'',1),coeff('防御による軽減率',R=>1-100/(100+R.stats.def))]);
  put('speed',[relative('移動速度',stat('speed'),'',2)]);
  put('harvest',[number('回収範囲',stat('pickup')),coeff('経験値補正',stat('xpMul',1))]);
  put('haste',[coeff('攻撃速度補正',stat('haste',1))]);
  put('recharge',[coeff('元素チャージ効率',stat('recharge',1))]);
  put('crit_rate',[coeff('会心率',stat('critRate'))]);
  put('crit_damage',[coeff('会心ダメージ',stat('critDmg'))]);
  put('shield_hp',[coeff('シールド量補正',stat('shieldMul',1))]);
  put('shield_range',[number('シールド半径',stat('shieldRange'))]);
  put('shield_damage',[coeff('毎秒の反撃威力',dmg(stat('shieldDmg'),'geo'))]);
  put('evo_amber_normal',[number('最大命中数',R=>amber().arrowPierce(R)+1,'体',0)],note('命中するたび爆発・炎の軌跡'));
  put('evo_amber_skill',[number('同時に使える伯爵',R=>amber().maxCharges(R),'体',0),coeff('最後の爆発威力',amberBunny)],note('敵を集めて跳ねる連続爆発'));
  put('evo_amber_burst',[relative('矢の雨の半径',R=>amber().burstRadius(R))],note('燃える地面・最後に流星の一斉射'));
  put('evo_launcher_pyro',[coeff('爆弾の威力',LM('pyro')),number('投げる爆弾',L('pyro','count'),'個',0)],note('子爆弾6個に分裂（初回12個）'));
  put('evo_launcher_hydro',[relative('水たまり半径',L('hydro','radius')),number('持続時間',L('hydro','life'),'秒')],note('動く渦潮が敵を吸い込む'));
  put('evo_launcher_cryo',[number('吹雪の時間',L('cryo','life'),'秒'),coeff('新たな氷ダメージ',LM('cryo'))],note('ときどき全体を凍結'));
  put('evo_launcher_electro',[coeff('雷雲の落雷威力',LM('electro','cloudMul'))],note('雷雲が追従・0.5秒ごとに落雷'));
  put('evo_launcher_anemo',[coeff('竜巻の威力',LM('anemo')),number('持続時間',L('anemo','life'),'秒')],note('動く竜巻が敵を巻き上げる'));
  put('evo_launcher_geo',[number('設置数',L('geo','count'),'個',0),relative('衝撃波の半径',L('geo','radius'))],note('造形物からシールドを供給'));
  put('evo_launcher_dendro',[relative('草むらの半径',L('dendro','radius')),number('持続時間',L('dendro','life'),'秒'),coeff('新たな開花の威力',LM('dendro','pulseMul'))],note('2秒ごとに開花爆発'));
  put('evo_xq_normal',[number('回る剣の本数',R=>xq().bladeCount(R),'本',0),relative('回転速度',R=>xq().spinRev(R),'回/秒')],note('剣が回り続け、水の剣閃が飛ぶ'));
  put('evo_ng_normal',[number('石粒の数',R=>ng().gemCount(R),'粒',0)],note('宝石が大型化・命中爆発・宝石の雨'));
  put('evo_cy_normal',[relative('薙ぎ払いの範囲',R=>cy().reach(R)),coeff('薙ぎ払いの威力',cySwing)],note('常時氷元素・剣気・氷柱で凍結'));
  put('bless_meteor',[coeff('流星の威力',R=>lv(R,'bless_meteor')?dmg(()=>7,'pyro')(R):0)],note('6秒ごとに流星が大爆発'));
  put('bless_firework',[coeff('経験値補正',stat('xpMul',1)),coeff('花火の威力',R=>lv(R,'bless_firework')?dmg(()=>9,'pyro')(R):0)],note('レベルアップ時に花火'));
  put('bless_dandelion',[coeff('大旋風の威力',R=>lv(R,'bless_dandelion')?dmg(()=>2.5,'anemo')(R):0)],note('40体討伐ごと・全回収品を吸い寄せる'));
  put('bless_favonius',[coeff('会心率',stat('critRate'))],note('会心時ときどき元素エネルギー'));
  put('bless_mora',[relative('モラ獲得量',stat('moraMul',1),'倍'),coeff('通常敵のモラ落下率',R=>lv(R,'bless_mora')?0.16:0.08)]);
  put('bless_scout',[relative('伯爵の再使用時間',R=>amber().skillCdBase(R),'秒'),coeff('元素チャージ効率',stat('recharge',1))]);

  /** Copy only the state read by the stat/kit calculators. No effects, RNG,
      gain callbacks, writes, or live run changes are performed. */
  function base(R,key,charId) {
    const up=G.progression.def(key), id=R?.charId||up?.char||charId||'amber';
    const ch=G.data.characters[id]||G.data.characters.amber;
    const X={charId:ch.id||id,char:ch,time:R?.time||0,levels:{...(R?.levels||{})},evolved:{...(R?.evolved||{})},
      buffs:{...(R?.buffs||{})},wstate:{...(R?.wstate||{})},player:{...(R?.player||{})},mora:R?.mora||0};
    if(!R&&up?.cat==='evo')for(const k of up.requires||[])X.levels[k]=G.upgrades[k].max;
    return X;
  }
  function at(B,key,l) {
    const R={...B,levels:{...B.levels},evolved:{...B.evolved}};
    if(l>0)R.levels[key]=l;else delete R.levels[key];
    if(G.upgrades[key]?.cat==='evo'){if(l>0)R.evolved[key]=true;else delete R.evolved[key]}
    R.stats=G.progression.computeStats(R);return R;
  }
  function value(row,v) {
    return row.kind==='percent'?pct(v):n(v,row.digits)+row.unit;
  }
  function metric(row,A,B) {
    const a=row.get(A),b=row.get(B);
    if(!Number.isFinite(b))return null;
    const known=Number.isFinite(a),change=known?b-a:null;
    let delta=known?(row.kind==='percent'?sign(change,pct):row.kind==='relative'&&Math.abs(a)>1e-8?sign(change/a,pct):sign(change,v=>n(v,row.digits)+row.unit)):null;
    return {label:row.label,before:known?a:null,after:b,change,delta,total:value(row,b),kind:row.kind};
  }
  function makeSpecial(R,key) {
    if(key==='_mora')return {rows:[{label:'モラ',before:R?.mora??null,after:R?R.mora+60:null,change:60,delta:'+60',total:R?n(R.mora+60,0):null}],notes:[]};
    if(key==='_heal'){const max=R?.player?.maxHp,cur=R?.player?.hp;return {rows:[{label:'HP回復',before:cur??null,after:Number.isFinite(max)&&Number.isFinite(cur)?Math.min(max,cur+max*.3):null,change:Number.isFinite(max)&&Number.isFinite(cur)?Math.min(max-cur,max*.3):null,delta:Number.isFinite(max)&&Number.isFinite(cur)?'+'+n(Math.min(max-cur,max*.3),1):'+30%',total:Number.isFinite(max)&&Number.isFinite(cur)?n(Math.min(max,cur+max*.3),1)+' / '+n(max,0):null}],notes:['最大HPの30%（上限まで）']}}
    return null;
  }
  function describe(R,key,target,options={}) {
    const special=makeSpecial(R,key);if(special)return special;
    const spec=M[key];if(!spec)throw Error('Missing skill preview: '+key);
    const up=G.upgrades[key],level=Math.max(0,Math.min(up.max,target??((R?.levels?.[key]||0)+1)));
    const B=base(R,key,options.charId),A=at(B,key,Math.max(0,level-1)),Z=at(B,key,level);
    const rows=spec.rows.map(x=>metric(x,A,Z)).filter(Boolean);
    const notes=spec.notes(Z);
    return {key,level,rows,notes};
  }
  function format(effect,{current=false}={}) {
    const rows=effect.rows||[];
    const changed=rows.filter(x=>x.change===null||Math.abs(x.change)>1e-8);
    const use=current?rows:(changed.length?changed:rows);
    const main=(!current&&!changed.length&&effect.notes?.length)?'':use.map(x=>current?x.label+' <b>'+x.total+'</b>':x.label+' <b>'+(x.delta===null?x.total:Math.abs(x.change||0)<=1e-8?'変化なし':x.delta)+'</b>').join('・');
    const totalRows=use.filter(x=>x.total!=null&&x.change!==null);
    const totals=current?'':totalRows.map(x=>(use.length>1?x.label+' ':'')+x.total).join('・');
    const tail=totals?'<span class="skill-effect-total">取得後：計 <b>'+totals+'</b></span>':'';
    return [main,tail,...(effect.notes||[])].filter(Boolean).join('\n');
  }
  const gain=(R,key,lv,opts)=>format(describe(R,key,lv,opts));
  const current=(R,key,lv,opts)=>format(describe(R,key,lv,opts),{current:true});
  // All legacy desc callers now route through the canonical preview. The
  // original catalog strings remain in the definitions for reference.
  for(const key of Object.keys(M))G.upgrades[key].desc=(level,R,opts)=>gain(R||null,key,level,opts);
  return {describe,format,gain,current,keys:()=>Object.keys(M),normalInterval};
})();
