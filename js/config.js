/* 全局可调参数 */
export const PHYSICS = {
  maxOmega: 500,        // 最大角速度 rad/s（≈4775 RPM）
  linearDrag: 0.35,     // 线性空气阻力 1/s
  quadraticDrag: 0.0040,// 平方空气阻力 1/rad
  staticFriction: 2.6,  // 轴承/静摩擦 rad/s 每步
  stopThreshold: 0.4,   // 低于此视为停止
  dt: 1 / 60,
};

export const AUDIO = {
  minRpm: 45,           // 低于此转速静音
  maxRpm: 4800,         // 满转速
  baseFreq: 90,         // 最低基频 Hz
  freqSlope: 0.152,     // Hz / RPM^freqExp（4800rpm ≈ 820Hz）
  freqExp: 1.0,
  gainExp: 0.62,        // 响度随转速的指数曲线
  minGain: 0.0,
  maxGain: 0.95,
  lpMin: 420,           // 低通下限（慢转时闷）
  lpMax: 6200,          // 低通上限（快转时亮）
  amDepth: 0.32,        // 「哇呜」幅度调制深度
  vibratoDepth: 0.018,  // 音高颤动深度（相对基频）
};

export const GAME = {
  streakMilestones: [3, 5, 10, 20, 30, 60],
  rpmMilestones: [1000, 2000, 3000, 4000, 4800],
  rpmBonus: { 1000: 50, 2000: 100, 3000: 200, 4000: 400, 4800: 800 },
  scorePerSecond: 10,
  storageKey: 'zhuzhiliao_best_v1',
};

export const BLUR = {
  startRpm: 700,        // 开始出现残影的转速
  fullRpm: 2600,        // 残影达到最大
  ghosts: 4,
  maxSpread: 1.15,      // 最大拖尾角 rad
};

export const INPUT = {
  rubGain: 0.30,        // 每 1px 纵向搓动带来的角速度 rad/s
  maxStrokeImpulse: 240,// 单次搓动上限
  shakeThreshold: 13,   // 摇一摇加速度阈值 m/s²
  shakeImpulse: 55,
  gestureRubGain: 120,  // 手势相对速度 → 角速度增益
};
