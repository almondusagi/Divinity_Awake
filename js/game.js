/* game.js — run lifecycle, pause stack, fixed-step simulation order.
   G.run is the single source of truth for an active run (null outside of runs). */
'use strict';
G.game = (function () {
  function newRun(charId, stageId) {
    if (!Object.prototype.hasOwnProperty.call(G.data.characters, charId) || !G.data.characters[charId].implemented) charId = 'amber';
    const ch = G.data.characters[charId];
    const R = {
      charId, stageId: Object.prototype.hasOwnProperty.call(G.data.stages, stageId) ? stageId : 'mondstadt', char: ch,
      time: 0,              // run clock (seconds) — stops while paused
      realTime: 0,
      pauses: new Set(),    // reasons: 'menu','levelup','chest','blur','cutin','result'
      over: false, victory: false,
      player: null,
      enemies: [], props: [],
      grid: new G.Grid(2.5),
      kills: 0, mora: 0, relicsFound: 0,
      damageDealt: 0, reactions: {}, maxCombo: 0,
      combo: 0, comboTimer: 0,
      levels: {},           // upgrade key -> level (run upgrades)
      evolved: {},          // evolution key -> true
      boss: null, bossDefeated: false,
      rerolls: 3, banishes: 0,
      notices: [],
    };
    return R;
  }

  const api = {
    start(charId, stageId) {
      const R = G.run = newRun(charId || 'amber', stageId);
      G.player.init(R);
      G.progression.initRun(R);
      G.weapons.initRun(R);
      G.enemies.initRun(R);
      G.spawner.initRun(R);
      G.loot.initRun(R);
      G.combat.initRun(R);
      G.fx.clear();
      G.view.cam.x = R.player.x; G.view.cam.y = R.player.y;
      G.view.cam.punch = 0; G.view.cam.zoom = 1;
      G.input.clear();
      G.bus.emit('runStart', R);
      return R;
    },
    pause(reason) { if (G.run) { G.run.pauses.add(reason); G.bus.emit('pauseChange', true); } },
    resume(reason) {
      const R = G.run; if (!R) return;
      const removed = R.pauses.delete(reason);
      // Only completing a real reward dialog earns protection, never simply
      // pressing pause/resume. If another pause is stacked, wait until the
      // simulation actually resumes so the full window is available.
      if (removed && (reason === 'levelup' || reason === 'chest')) R.rewardGuardPending = true;
      G.input.clear();
      if (!R.pauses.size) {
        if (R.rewardGuardPending && !R.over && R.player.hp > 0) {
          R.player.rewardGuard = 1;
          R.player.invuln = Math.max(R.player.invuln || 0, R.player.rewardGuard);
        }
        R.rewardGuardPending = false;
        G.bus.emit('pauseChange', false);
      }
    },
    isPaused() { return !G.run || G.run.pauses.size > 0; },

    /** one fixed simulation step */
    step(dt) {
      const R = G.run; if (!R || R.over) return;
      R.realTime += dt;
      if (api.isPaused()) return;
      if (G.input.consume('pause')) { G.bus.emit('requestPause'); return; }
      const hs = G.fx.hitstopActive();
      const sdt = hs ? 0 : dt * (G.fx.timeScale || 1);
      if (sdt > 0) {
        R.time += sdt;
        G.player.update(R, sdt);
        // Reuse the array and preserve order for targeting and stable draw ties.
        R.grid.clear();
        const enemies = R.enemies;
        let live = 0;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i]; if (e.dead) continue;
          enemies[live++] = e;
          if (!e.dying) R.grid.insert(e);
        }
        enemies.length = live;
        G.spawner.update(R, sdt);
        G.enemies.update(R, sdt);
        // A lethal hit must not open a level-up or chest on the way to results.
        if (R.player.hp <= 0 && !R.bossDefeated && !(G.debug && G.debug.godMode)) { api.end(false); return; }
        G.weapons.update(R, sdt);
        G.combat.update(R, sdt);
        G.loot.update(R, sdt);
        G.progression.update(R, sdt);
        G.godfall && G.godfall.update(R, sdt);   // v6: god's last words → fade → chest (ends the run when the chest is opened)
        for (let i = R.props.length - 1; i >= 0; i--) { const p = R.props[i]; if (p.update && p.update(R, sdt, p) === false) R.props.splice(i, 1); }
        // combo decay
        if (R.combo > 0) { R.comboTimer -= sdt; if (R.comboTimer <= 0) R.combo = 0; }
      }
      if (G.debug && G.debug.godMode) R.player.hp = Math.max(R.player.hp, 1);
      // v6: no auto-victory — the stage clears when the god's chest is opened (js/godfall.js). Once the god has fallen the player can't die.
      if (R.bossDefeated) { R.player.invuln = Math.max(R.player.invuln || 0, 0.5); if (R.player.hp < 1) R.player.hp = 1; }
      if (R.player.hp <= 0 && !R.over) api.end(false);
    },

    /** end the run; victory=true when the final chest is opened */
    end(victory, reason) {
      const R = G.run; if (!R || R.over) return;
      R.over = true; R.victory = !!victory; R.endReason = reason || (victory ? 'clear' : 'defeat');
      const S = G.save.data;
      S.mora += Math.floor(R.mora);
      S.stats.runs++; S.stats.kills += R.kills; S.stats.totalMora += Math.floor(R.mora);
      if (victory) S.stats.clears++;
      // stage clear (v5): unlocks the next stage / characters. A debug "no record" run restores the save on runEnd.
      if (victory) { if (!S.cleared || typeof S.cleared !== 'object') S.cleared = {}; if (!S.cleared[R.stageId]) R.firstClear = true; S.cleared[R.stageId] = true; }
      S.stats.bestTime = Math.max(S.stats.bestTime, Math.floor(R.time));
      S.stats.bestKills = Math.max(S.stats.bestKills, R.kills);
      if (R.relicsFound) S.relics.unopened += R.relicsFound;
      G.save.write();
      G.bus.emit('runEnd', R);
    },
    /** leave the run and go back to the home screen (keeps mora already banked by end()) */
    leave() { G.run = null; G.fx.clear(); },
  };
  return api;
})();
