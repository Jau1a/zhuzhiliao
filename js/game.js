/* 挑战玩法：连续鸣叫 + 峰值转速 + 得分，最好成绩本地持久化 */
import { GAME } from './config.js';

function load(storage) {
  try {
    const raw = storage.getItem(GAME.storageKey);
    return raw ? JSON.parse(raw) : null;
  } catch (_e) { return null; }
}

export class Game {
  constructor(storage) {
    this.storage = storage;
    this.records = load(storage) || { bestStreak: 0, bestRpm: 0, bestScore: 0 };
    this.reset();
  }

  reset() {
    this.score = 0;
    this.streak = 0;          // 当前连续鸣叫（秒）
    this.lastStreak = 0;
    this.totalBuzz = 0;       // 累计鸣叫时长
    this.peakRpm = 0;         // 本局峰值转速
    this.rpmBonusEarned = 0;
    this.streakMilestones = new Set();
    this.rpmMilestones = new Set();
    this.bestStreak = this.records.bestStreak || 0;
    this.bestRpm = this.records.bestRpm || 0;
    this.bestScore = this.records.bestScore || 0;
    this.events = [];
  }

  /* buzzing：当前是否有声音（rpm >= 阈值） */
  onFrame(dt, rpm, buzzing) {
    if (buzzing) {
      this.streak += dt;
      this.totalBuzz += dt;
      if (rpm > this.peakRpm) this.peakRpm = rpm;

      for (const m of GAME.streakMilestones) {
        if (this.streak >= m && !this.streakMilestones.has(m)) {
          this.streakMilestones.add(m);
          this.events.push({ type: 'streak', value: m });
        }
      }
      for (const m of GAME.rpmMilestones) {
        if (rpm >= m && !this.rpmMilestones.has(m)) {
          this.rpmMilestones.add(m);
          this.rpmBonusEarned += GAME.rpmBonus[m];
          this.events.push({ type: 'rpm', value: m });
        }
      }
    } else {
      if (this.streak > 0.2) this.lastStreak = this.streak;
      this.streak = 0;
    }

    this.score = Math.floor(this.totalBuzz * GAME.scorePerSecond) + this.rpmBonusEarned;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    if (this.peakRpm > this.bestRpm) this.bestRpm = this.peakRpm;
    if (this.score > this.bestScore) this.bestScore = this.score;
  }

  persist() {
    try {
      this.storage.setItem(GAME.storageKey, JSON.stringify({
        bestStreak: this.bestStreak,
        bestRpm: Math.round(this.bestRpm),
        bestScore: this.bestScore,
      }));
      this.records = { bestStreak: this.bestStreak, bestRpm: Math.round(this.bestRpm), bestScore: this.bestScore };
    } catch (_e) { /* 存储不可用时静默 */ }
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
