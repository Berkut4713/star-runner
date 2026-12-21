// Скрытая адаптивная сложность.
// На каждого пилота хранится один параметр skill (0..1):
//   0   — совсем просто (для малышей),
//   0.5 — прежний баланс игры,
//   1   — сложнее прежнего максимума.
// Параметры забега считаются из CFG.difficulty — там тройки значений
// [skill=0, skill=0.5, skill=1]. Никаких кнопок в интерфейсе нет.

const Difficulty = {
  // Приводит skill к допустимому диапазону 0..1
  clamp(skill) {
    const s = Number(skill);
    if (!isFinite(s)) return CFG.difficulty.start;
    return Math.max(0, Math.min(1, s));
  },

  // Линейная интерполяция
  _lerp(a, b, t) {
    return a + (b - a) * t;
  },

  // Кусочно-линейная интерполяция тройки значений по skill
  _pick(triple, skill) {
    const s = this.clamp(skill);
    if (s <= 0.5) return this._lerp(triple[0], triple[1], s / 0.5);
    return this._lerp(triple[1], triple[2], (s - 0.5) / 0.5);
  },

  // Все параметры сложности для текущего skill
  params(skill) {
    const d = CFG.difficulty;
    const s = this.clamp(skill);
    return {
      skill: s,
      speedGrow: this._pick(d.speedGrow, s),
      speedMax: this._pick(d.speedMax, s),
      enemyStartMs: this._pick(d.enemyStartMs, s),
      enemyMaxDelayMs: CFG.spawn.enemyMaxDelayMs,
      enemyMinDelayMs: this._pick(d.enemyMinDelayMs, s),
      spawnRampSec: this._pick(d.spawnRampSec, s),
      polypStartSec: this._pick(d.polypStartSec, s),
      polypMaxChance: this._pick(d.polypMaxChance, s),
      polypShotMinMs: this._pick(d.polypShotMinMs, s),
      polypShotMaxMs: this._pick(d.polypShotMaxMs, s),
      acidSpeedMul: this._pick(d.acidSpeedMul, s),
      pickupMinMs: this._pick(d.pickupMinMs, s),
      pickupMaxMs: this._pick(d.pickupMaxMs, s)
    };
  },

  // Оценка забега: 0.7 веса за время жизни + 0.3 за убийства.
  // 0.5 — порог «уверенной игры» (около 40-45 секунд и немного убийств).
  performance(stats) {
    const elapsed = Math.max(0, Number(stats && stats.elapsed) || 0);
    const kills = Math.max(0, Number(stats && stats.kills) || 0);
    const perfTime = Math.min(elapsed / 60, 1.5);
    const perfKills = Math.min(kills / 20, 1.5);
    return 0.7 * perfTime + 0.3 * perfKills;
  },

  // Постоянный skill профиля по итогам забега.
  // Вниз спускаемся охотнее, вверх — только после нескольких хороших забегов подряд.
  evaluateRun(stats, currentSkill, goodStreak) {
    const d = CFG.difficulty;
    const skill = this.clamp(currentSkill);
    const perf = this.performance(stats);
    let next = skill;
    let streak = Math.max(0, Number(goodStreak) || 0);

    if (perf >= d.threshold) {
      streak += 1;
      if (streak >= d.goodRunsToRaise) {
        next = Math.min(1, skill + d.stepUp);
        streak = 0;
      }
    } else {
      streak = 0;
      const drop = Math.min(d.stepDownMax, (d.threshold - perf) * 0.16);
      next = Math.max(0, skill - drop);
    }

    return {
      perf: Math.round(perf * 1000) / 1000,
      skill: Math.round(next * 10000) / 10000,
      goodStreak: streak
    };
  },

  // Мягкая подстройка «на лету»: при быстрой потере жизни временно
  // снижаем сложность текущего забега. Постоянный skill профиля не трогаем.
  quickEase(runSkill, elapsedSec, lastHitElapsed) {
    const d = CFG.difficulty;
    const current = this.clamp(runSkill);
    const t = Math.max(0, Number(elapsedSec) || 0);
    const prev = lastHitElapsed === null || lastHitElapsed === undefined
      ? null
      : Number(lastHitElapsed);
    const hasPrev = prev !== null && isFinite(prev);

    let drop = 0;
    if (t <= d.earlyHitSec) {
      drop = d.runDownAtHit;
    } else if (hasPrev && t - prev <= d.quickSecondHitSec) {
      drop = d.runDownAtHit;
    }

    return {
      runSkill: drop > 0 ? Math.max(0, Math.round((current - drop) * 10000) / 10000) : current,
      dropped: drop > 0,
      lastHitElapsed: t
    };
  }
};
