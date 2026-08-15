/* 多操作输入：鼠标拖拽 / 触摸（竖搓=搓动，横拖=转视角，双指=缩放）/ 摇一摇 */
import { INPUT } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class InputController {
  constructor(el, cb) {
    this.el = el;
    this.cb = cb || {};
    this.pointers = new Map();
    this.pinchDist = 0;
    this._shakeCooldown = 0;
    this._bind();
  }

  _bind() {
    const el = this.el;
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => this._down(e));
    el.addEventListener('pointermove', (e) => this._move(e));
    el.addEventListener('pointerup', (e) => this._up(e));
    el.addEventListener('pointercancel', (e) => this._up(e));
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cb.onZoom && this.cb.onZoom(e.deltaY > 0 ? -1 : 1);
    }, { passive: false });
    window.addEventListener('devicemotion', (e) => this._motion(e));
  }

  _down(e) {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
    try { this.el.setPointerCapture(e.pointerId); } catch (_) {}
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  _move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDist > 0 && Math.abs(d - this.pinchDist) > 4) {
        const factor = d / this.pinchDist;
        this.cb.onZoom && this.cb.onZoom(factor > 1 ? 1 : -1);
      }
      this.pinchDist = d;
      return;
    }

    // 右键拖拽 = 全方位旋转视角
    if (p.button === 2) {
      this.cb.onOrbit && this.cb.onOrbit(-dx * 0.006, dy * 0.004);
      return;
    }

    // 单指/左键：纵向=搓动，横向=转视角
    if (Math.abs(dy) >= Math.abs(dx)) {
      const impulse = clamp(-dy * INPUT.rubGain, -INPUT.maxStrokeImpulse, INPUT.maxStrokeImpulse);
      this.cb.onRub && this.cb.onRub(impulse);
    } else {
      this.cb.onOrbit && this.cb.onOrbit(-dx * 0.006, 0);
    }
  }

  _up(e) {
    this.pointers.delete(e.pointerId);
    this.pinchDist = 0;
  }

  _motion(e) {
    const now = performance.now();
    if (now < this._shakeCooldown) return;
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a) return;
    const mag = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
    if (mag > INPUT.shakeThreshold) {
      // 抖动越猛，冲量越大
      const impulse = INPUT.shakeImpulse * Math.min(2.2, (mag - INPUT.shakeThreshold) / INPUT.shakeThreshold + 1);
      this.cb.onShake && this.cb.onShake(impulse);
      this._shakeCooldown = now + 110;
    }
  }

  dispose() {
    // 事件监听由 window/el 持有，页面生命周期内无需显式解绑
  }
}
