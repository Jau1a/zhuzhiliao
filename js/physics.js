/* 旋转物理模拟：搓动给角速度，空气阻力（线性+平方）+ 静摩擦使其衰减直至停止 */
import { PHYSICS } from './config.js';

export function rpmFromOmega(omega) {
  return Math.abs(omega) * 60 / (2 * Math.PI);
}

export class Simulator {
  constructor(cfg = PHYSICS) {
    this.cfg = cfg;
    this.omega = 0;   // 角速度 rad/s（有符号，方向即旋转方向）
    this.angle = 0;   // 累计角度 rad
  }

  /* 搓动：给一个角速度增量，受最大值限制 */
  applyImpulse(dw) {
    this.omega += dw;
    const m = this.cfg.maxOmega;
    if (this.omega > m) this.omega = m;
    if (this.omega < -m) this.omega = -m;
  }

  /* 步进：空气阻力 + 静摩擦 + 停止阈值 */
  step(dt = this.cfg.dt) {
    let w = this.omega;
    const { linearDrag, quadraticDrag, staticFriction, stopThreshold } = this.cfg;

    // 空气阻力：-k1*w - k2*w*|w|
    w += (-linearDrag * w - quadraticDrag * w * Math.abs(w)) * dt;

    // 静摩擦：抵消运动，小转速直接停
    const fr = staticFriction * dt;
    if (Math.abs(w) <= fr) w = 0;
    else w -= Math.sign(w) * fr;

    if (Math.abs(w) < stopThreshold) w = 0;

    this.omega = w;
    this.angle = (this.angle + w * dt) % (2 * Math.PI);
    return this.omega;
  }

  get rpm() {
    return rpmFromOmega(this.omega);
  }
}
